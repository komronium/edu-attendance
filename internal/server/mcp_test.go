package server

import (
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"attendance/internal/auth"
	"attendance/internal/oxu"
	"attendance/internal/store"
)

const testToken = "tok_0123456789abcdefghijklmnopqrstuvwxyz"

// newMCPEnv is a server with the MCP token set and the clock on Thursday 10 December 2026, 12:00 in
// Tashkent: the course's para 3 (11:30-12:50) is running, para 4 is still ahead.
func newMCPEnv(t *testing.T, token string) (*env, *store.Store) {
	t.Helper()
	dir := t.TempDir()
	db, err := store.Open(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	if err := auth.Create(filepath.Join(dir, "auth.json"), "parol-123"); err != nil {
		t.Fatal(err)
	}
	a, err := auth.Load(filepath.Join(dir, "auth.json"))
	if err != nil {
		t.Fatal(err)
	}
	clock := time.Date(2026, 12, 10, 12, 0, 0, 0, store.Tashkent())
	h, err := New(Config{Store: db, Auth: a, Web: fstest.MapFS{"index.html": {Data: []byte("<h1>index</h1>")}},
		MCPToken: token, Version: "test", Now: func() time.Time { return clock }})
	if err != nil {
		t.Fatal(err)
	}
	e := &env{t: t}
	e.srv = newTestServer(t, h)
	return e, db
}

// rpcCall posts one JSON-RPC request to the given MCP address and returns the HTTP status and the decoded body.
func (e *env) rpcCall(path, method string, params any, headers ...string) (int, map[string]any, string) {
	e.t.Helper()
	msg := map[string]any{"jsonrpc": "2.0", "id": 7, "method": method}
	if params != nil {
		msg["params"] = params
	}
	raw, _ := json.Marshal(msg)
	res, body := e.do("POST", path, string(raw), append([]string{"Content-Type", "application/json", "Accept", "application/json, text/event-stream"}, headers...)...)
	var out map[string]any
	json.Unmarshal([]byte(body), &out)
	return res.StatusCode, out, body
}

func (e *env) tool(name string, args map[string]any) (map[string]any, string) {
	e.t.Helper()
	status, out, body := e.rpcCall("/mcp/"+testToken, "tools/call", map[string]any{"name": name, "arguments": args})
	if status != 200 {
		e.t.Fatalf("%s: %d %s", name, status, body)
	}
	res, _ := out["result"].(map[string]any)
	if res == nil {
		e.t.Fatalf("%s: no result: %s", name, body)
	}
	if res["isError"] == true {
		return res, body
	}
	sc, _ := res["structuredContent"].(map[string]any)
	if sc == nil {
		e.t.Fatalf("%s: no structuredContent: %s", name, body)
	}
	return sc, body
}

func TestMCPOffWithoutToken(t *testing.T) {
	e, _ := newMCPEnv(t, "")
	for _, p := range []string{"/mcp", "/mcp/", "/mcp/anything-at-all-anything-at-all-xx"} {
		if status, _, _ := e.rpcCall(p, "initialize", nil); status != 404 {
			t.Errorf("%s without a configured token: %d, want 404", p, status)
		}
	}
	// a token too short to be safe keeps it off as well
	e, _ = newMCPEnv(t, "short")
	if status, _, _ := e.rpcCall("/mcp/short", "initialize", nil); status != 404 {
		t.Errorf("short token: %d, want 404", status)
	}
}

func TestMCPAuth(t *testing.T) {
	e, _ := newMCPEnv(t, testToken)
	if status, _, _ := e.rpcCall("/mcp/"+testToken+"x", "initialize", nil); status != 404 {
		t.Errorf("wrong token in the address: %d", status)
	}
	if status, _, _ := e.rpcCall("/mcp", "initialize", nil); status != 404 {
		t.Errorf("no token: %d", status)
	}
	if status, _, _ := e.rpcCall("/mcp", "initialize", nil, "Authorization", "Bearer nope"); status != 404 {
		t.Errorf("wrong bearer: %d", status)
	}
	if status, out, body := e.rpcCall("/mcp", "initialize", map[string]any{"protocolVersion": "2025-06-18"}, "Authorization", "Bearer "+testToken); status != 200 || out["result"] == nil {
		t.Errorf("bearer token: %d %s", status, body)
	}
	// the app's own login does not open it
	e.login()
	if status, _, _ := e.rpcCall("/mcp", "initialize", nil, "Cookie", e.cookie, "X-Requested-With", "attendance"); status != 404 {
		t.Errorf("session cookie must not open /mcp: %d", status)
	}
	// and the token does not open the app's API
	if res, _ := e.do("GET", "/api/students", "", "Authorization", "Bearer "+testToken); res.StatusCode != 401 {
		t.Errorf("the MCP token must not open /api: %d", res.StatusCode)
	}
	// a page in a browser (it sends Origin) is refused, whatever the token
	if status, _, _ := e.rpcCall("/mcp/"+testToken, "initialize", nil, "Origin", "https://evil.example"); status != 403 {
		t.Errorf("Origin: %d, want 403", status)
	}
	res, _ := e.do("GET", "/mcp/"+testToken, "")
	if res.StatusCode != 405 || res.Header.Get("Allow") != "POST" {
		t.Errorf("GET: %d %q, want 405 Allow: POST", res.StatusCode, res.Header.Get("Allow"))
	}
	res, _ = e.do("DELETE", "/mcp/"+testToken, "")
	if res.StatusCode != 405 {
		t.Errorf("DELETE: %d", res.StatusCode)
	}
}

func TestMCPProtocol(t *testing.T) {
	e, _ := newMCPEnv(t, testToken)
	path := "/mcp/" + testToken
	status, out, body := e.rpcCall(path, "initialize", map[string]any{"protocolVersion": "2025-03-26", "capabilities": map[string]any{}, "clientInfo": map[string]any{"name": "t", "version": "1"}})
	if status != 200 {
		t.Fatalf("initialize: %d %s", status, body)
	}
	res := out["result"].(map[string]any)
	if res["protocolVersion"] != "2025-03-26" {
		t.Errorf("a supported version is echoed: %v", res["protocolVersion"])
	}
	if _, ok := res["capabilities"].(map[string]any)["tools"]; !ok {
		t.Errorf("tools capability: %s", body)
	}
	if out["id"].(float64) != 7 || out["jsonrpc"] != "2.0" {
		t.Errorf("envelope: %s", body)
	}
	_, out, _ = e.rpcCall(path, "initialize", map[string]any{"protocolVersion": "1999-01-01"})
	if v := out["result"].(map[string]any)["protocolVersion"]; v != "2025-06-18" {
		t.Errorf("an unknown version gets ours: %v", v)
	}

	// notifications and a client's responses are accepted with no body
	r, b := e.do("POST", path, `{"jsonrpc":"2.0","method":"notifications/initialized"}`, "Content-Type", "application/json")
	if r.StatusCode != 202 || b != "" {
		t.Errorf("notification: %d %q", r.StatusCode, b)
	}
	if _, out, _ := e.rpcCall(path, "ping", nil); out["result"] == nil {
		t.Error("ping")
	}
	if _, out, _ := e.rpcCall(path, "resources/write", nil); out["error"].(map[string]any)["code"].(float64) != -32601 {
		t.Error("unknown method must be -32601")
	}
	if r, b := e.do("POST", path, `{not json`); r.StatusCode != 200 || !strings.Contains(b, "-32700") {
		t.Errorf("parse error: %d %s", r.StatusCode, b)
	}
	if r, b := e.do("POST", path, strings.Repeat(" ", maxMCPBody+10)); r.StatusCode != 413 {
		t.Errorf("large body: %d %s", r.StatusCode, b)
	}
	// a batch: one answer per request, none for the notification
	r, b = e.do("POST", path, `[{"jsonrpc":"2.0","id":1,"method":"ping"},{"jsonrpc":"2.0","method":"notifications/initialized"},{"jsonrpc":"2.0","id":2,"method":"tools/list"}]`)
	var batch []map[string]any
	if json.Unmarshal([]byte(b), &batch) != nil || len(batch) != 2 {
		t.Errorf("batch: %d %s", r.StatusCode, b)
	}

	_, out, body = e.rpcCall(path, "tools/list", nil)
	tools := out["result"].(map[string]any)["tools"].([]any)
	names := []string{}
	for _, x := range tools {
		tool := x.(map[string]any)
		names = append(names, tool["name"].(string))
		ann := tool["annotations"].(map[string]any)
		if ann["readOnlyHint"] != true || ann["destructiveHint"] != false {
			t.Errorf("%s must be marked read-only: %v", tool["name"], ann)
		}
		if tool["inputSchema"].(map[string]any)["type"] != "object" {
			t.Errorf("%s: input schema", tool["name"])
		}
	}
	if got := strings.Join(names, ","); got != "bugun,kutayotgan,jadval,bildirishnomalar" {
		t.Errorf("tools: %s", got)
	}
	if _, out, _ := e.rpcCall(path, "tools/call", map[string]any{"name": "delete_everything"}); out["error"] == nil {
		t.Error("an unknown tool is an error")
	}
}

// seed is a small week: the course's lessons (one finished, one left open, some never started), a site
// lesson with a plan, an unsaved site lesson, a clash next Monday, two students and a notification.
func seed(t *testing.T, db *store.Store) {
	t.Helper()
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	_, err := db.AddStudents([]any{"Aliyev Valijon", "Karimova Nodira"})
	must(err)
	students, err := db.Students()
	must(err)
	done, err := db.StartSession("2026-12-10", "K4 / 309", "Saralash", 1, 0)
	must(err)
	must(db.UpdateMark(done, students[0].ID, ptr(false), false, nil))
	must(db.FinishSession(done, "Saralash", 0))
	_, err = db.StartSession("2026-12-08", "K4 / 309", "", 2, 0)
	must(err)
	must(db.SetLessonPlan("2026-12-10", 5.0, "Cloud", "SM2-KT-22", "Docker", []any{}, false, ""))
	must(db.SetOxuOwner("123456"))
	data := oxu.Data{Account: "123456",
		Lessons: []oxu.Lesson{
			{Date: "2026-12-10", Para: "5", Subject: "Bulutli texnologiyalar(Cloud)", Type: "Amaliy mashg'ulot", Group: "SM2-KT-22", Room: "4-o'quv bino, 306-informatika xonasi"},
			{Date: "2026-12-14", Para: "3", Subject: "Web texnologiyalari", Type: "Ma'ruza", Group: "W-1", Room: "Zoom"},
		},
		Unsaved:   []oxu.Lesson{{Date: "2026-12-09", Para: "2", Subject: "Tibbiyotda AT", Type: "Amaliy", Group: "14-OHI-26"}},
		Fetched:   map[string]float64{"lessons": 1765335600, "unsaved": 1765335600},
		Documents: []oxu.Document{{ID: "5&x", Type: "Ogohlantirish", Name: "Davomat haqida", Date: "2026-12-05"}, {ID: "1", Type: "Buyruq", Name: "Eski", Date: "2026-10-01"}},
		Plan:      &oxu.WorkPlan{Year: "2026-2027", Exists: false},
		Periods:   []oxu.KPIPeriod{{Label: "2026 — Dekabr", Items: []oxu.KPIItem{{Title: "Maqola", Max: "10"}, {Title: "Rektor ustamasi", Max: "5"}, {Title: "Bo'sh", Max: "0"}}}},
		Open:      []oxu.OpenLesson{{Date: "2026-12-09", Para: "3", Subject: "Algoritmlash", Group: "2-ATT-25", Status: "Tasdiqlangan"}},
	}
	raw, _ := json.Marshal(data)
	must(db.SaveOxu(raw))
	must(db.AddNotification("lesson", "Jadval o'zgardi", "14-dekabr, 3-para: Web texnologiyalari", "#/jadval"))
}

func ptr[T any](v T) *T { return &v }

func lessonsByPara(t *testing.T, list any) map[float64]map[string]any {
	t.Helper()
	out := map[float64]map[string]any{}
	for _, x := range list.([]any) {
		l := x.(map[string]any)
		out[l["para"].(float64)] = l
	}
	return out
}

func TestMCPBugun(t *testing.T) {
	e, db := newMCPEnv(t, testToken)
	seed(t, db)
	out, body := e.tool("bugun", nil)
	if out["sana"] != "2026-12-10" || out["hafta_kuni"] != "payshanba" || out["hozir"] != "2026-12-10 12:00" {
		t.Fatalf("day: %v %v %v", out["sana"], out["hafta_kuni"], out["hozir"])
	}
	today := lessonsByPara(t, out["darslar"])
	if len(today) != 3 {
		t.Fatalf("today's lessons: %s", body)
	}
	if l := today[3]; l["davomat"] != "olingan" || l["keldi"].(float64) != 1 || l["jami"].(float64) != 2 || l["manba"] != "ilova" || l["mavzu"] != "Saralash" || l["vaqt"] != "11:30–12:50" {
		t.Errorf("para 3, the finished course lesson: %v", l)
	}
	if l := today[4]; l["davomat"] != "kutilmoqda" || l["reja"] != "yo'q" {
		t.Errorf("para 4, still ahead: %v", l)
	}
	if l := today[5]; l["manba"] != "sayt" || l["fan"] != "Bulutli texnologiyalar(Cloud)" || l["reja"] != "bor" || l["mavzu"] != "Docker" || l["xona"] != "K4 / 306" || l["turi"] != "Amaliy" {
		t.Errorf("para 5, the site lesson with a plan: %v", l)
	}
	if next := out["keyingi_dars"].(map[string]any); next["para"].(float64) != 4 {
		t.Errorf("next lesson: %v", next)
	}
	if tomorrow := out["ertaga"].([]any); len(tomorrow) != 0 {
		t.Errorf("Friday has no lessons: %v", tomorrow)
	}
	texts := []string{}
	urgentDone := false
	for _, x := range out["kutayotgan"].([]any) {
		task := x.(map[string]any)
		texts = append(texts, task["matn"].(string))
		if task["daraja"] == "keyinroq" {
			urgentDone = true
		} else if urgentDone {
			t.Errorf("an urgent item after a later one: %v", task)
		}
	}
	joined := strings.Join(texts, "\n")
	for _, want := range []string{
		"Ustma-ust: 2026-12-14 (dushanba), 3-para",
		"Davomat olinmagan: 5 ta dars (2-ATT-25: 4, saytda: 1)",
		"Bugun 3, 4-para: reja yo'q", // para 3 is running: its plan still counts
		"1 ta yangi bildirishnoma",
		"Bugun 1 ta darsga hali tayyor emassiz",
		"1 ta qarz topshirilmagan",
		"Ochiq dars bayonnomasi yozilmagan: 1 ta",
		"Shaxsiy ish rejasi yaratilmagan (2026-2027 o'quv yili)",
		"Yangi hujjat: Ogohlantirish — Davomat haqida (2026-12-05)",
		"Ustama: 1 ta band ochiq, 20-dekabrgacha 10 kun", // due by the 20th, not the month's end
	} {
		if !strings.Contains(joined, want) {
			t.Errorf("Kutayotgan lacks %q:\n%s", want, joined)
		}
	}
	if strings.Contains(joined, "Eski") {
		t.Error("a document older than two weeks is not news")
	}
	if !strings.Contains(body, `hujjat.asp?id=5%26x`) {
		t.Error("the document's id is escaped in its link")
	}
	// no student is named anywhere, only counted
	for _, name := range []string{"Aliyev", "Valijon", "Karimova", "Nodira"} {
		if strings.Contains(body, name) {
			t.Errorf("a student's name left through MCP: %s", name)
		}
	}
	m := out["malumot"].(map[string]any)
	if m["jadval_oqilgan"] == nil || m["oxirgi_sinxron"] == nil {
		t.Errorf("freshness: %v", m)
	}
	// another day
	out, _ = e.tool("bugun", map[string]any{"sana": "2026-12-14"})
	if l := lessonsByPara(t, out["darslar"]); len(out["darslar"].([]any)) != 3 || l[3] == nil {
		t.Errorf("Monday: %v", out["darslar"])
	}
	if res, _ := e.tool("bugun", map[string]any{"sana": "10.12.2026"}); res["isError"] != true {
		t.Errorf("a bad date is a tool error: %v", res)
	}
}

func TestMCPJadvalAndNotes(t *testing.T) {
	e, db := newMCPEnv(t, testToken)
	seed(t, db)
	out, body := e.tool("jadval", nil)
	if out["dan"] != "2026-12-07" || out["gacha"] != "2026-12-13" {
		t.Errorf("default week: %v-%v", out["dan"], out["gacha"])
	}
	// Mon-Thu two course lessons each (from the first one recorded, Tuesday), the site's on Wed and Thu
	if n := len(out["darslar"].([]any)); n != 8 {
		t.Errorf("week's lessons: %d %s", n, body)
	}
	out, _ = e.tool("jadval", map[string]any{"dan": "2026-12-14", "gacha": "2026-12-14"})
	clashes := out["ustma_ust"].([]any)
	if len(clashes) != 1 || clashes[0].(map[string]any)["para"].(float64) != 3 {
		t.Errorf("Monday's clash: %v", clashes)
	}
	if res, _ := e.tool("jadval", map[string]any{"dan": "2026-01-01", "gacha": "2026-12-31"}); res["isError"] != true {
		t.Error("a year is too long a range")
	}
	if res, _ := e.tool("jadval", map[string]any{"dan": "2026-12-14", "gacha": "2026-12-01"}); res["isError"] != true {
		t.Error("a range that ends before it starts")
	}

	out, _ = e.tool("bildirishnomalar", map[string]any{"soni": 5})
	if out["oqilmagan"].(float64) != 1 || len(out["bildirishnomalar"].([]any)) != 1 {
		t.Errorf("notifications: %v", out)
	}
	// reading through MCP marks nothing read
	notes, _ := db.Notifications()
	if notes[0].ReadAt != nil {
		t.Error("MCP must not mark notifications read")
	}
	if res, _ := e.tool("bildirishnomalar", map[string]any{"soni": 1000}); res["isError"] != true {
		t.Error("soni over 100")
	}
}

func TestMCPWithoutSync(t *testing.T) {
	e, _ := newMCPEnv(t, testToken)
	out, _ := e.tool("kutayotgan", nil)
	tasks := out["kutayotgan"].([]any)
	// para 3 is running and para 4 ahead, neither planned; and the sync was never set up
	if len(tasks) != 2 || tasks[0].(map[string]any)["matn"] != "Bugun 3, 4-para: reja yo'q" ||
		!strings.Contains(tasks[1].(map[string]any)["matn"].(string), "Sinxronlash sozlanmagan") {
		t.Errorf("an empty app: %v", tasks)
	}
	out, _ = e.tool("bugun", nil)
	if len(out["darslar"].([]any)) != 2 { // the course's Thursday lessons, nothing synced
		t.Errorf("empty day: %v", out["darslar"])
	}
}

func TestLogPathHidesToken(t *testing.T) {
	if got := logPath("/mcp/" + testToken); strings.Contains(got, testToken) {
		t.Errorf("logPath: %s", got)
	}
	if logPath("/api/x") != "/api/x" {
		t.Error("other paths are kept")
	}
}

// The day is computed from constants that also live in the page's JS; they must say the same.
func TestMCPMirrorsPageRules(t *testing.T) {
	read := func(p string) string {
		b, err := os.ReadFile(filepath.Join("..", "..", "web", p))
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	rules := read("lib/rules.js")
	line := regexp.MustCompile(`const COURSE = \{[^\n]*\};`).FindString(rules)
	for _, want := range []string{
		fmt.Sprintf(`subject: %q`, course.Subject), fmt.Sprintf(`type: %q`, course.Type), fmt.Sprintf(`group: %q`, course.Group),
		fmt.Sprintf(`room: %q`, course.Room), `days: [1, 2, 3, 4]`, `slotOf: { 1: 3, 2: 4 }`,
	} {
		if !strings.Contains(line, want) {
			t.Errorf("COURSE in rules.js differs from course in mcpday.go: lacks %s in %s", want, line)
		}
	}
	dates := read("lib/dates.js")
	for p := 1; p <= 9; p++ {
		want := fmt.Sprintf(`%d: [%q, %q]`, p, paraTimes[p][0], paraTimes[p][1])
		if !strings.Contains(dates, want) {
			t.Errorf("PARA_TIMES in dates.js differs for para %d (want %s)", p, want)
		}
	}
	for _, re := range []string{`/patent|dgu/i`, `/monografiya|darslik|qo.llanma/i`, `/maqola|tezis|anjuman/i`, `GRADED_BY_OTHERS = /ma.suliyati|moddiy texnik|rektor ustamasi/i`, `SKIPPED = -1`} {
		if !strings.Contains(rules, re) {
			t.Errorf("rules.js no longer has %s; update mcpday.go to match", re)
		}
	}
	for file, res := range map[string][]string{
		"lib/rules.js":  {`/jarima|yuritilmasligi|o.tkazmaganlik/i`, `/\bLMS\b/i`, `/shogird|shogirt/i`},
		"lib/ustama.js": {`/mahalliy\s+OAK\s+maqola/i`, `itemKind(p.item) !== "mentor"`},
		"lib/lms.js":    {`/\b[A-Z]*\d*-[A-Z]+-(\d{2})\b/`, `/(\d+)\s*-\s*semestr/i`, `m >= 9 ? y + "-kuz"`},
	} {
		src := read(file)
		for _, re := range res {
			if !strings.Contains(src, re) {
				t.Errorf("%s no longer has %s; update the bonus item rules in mcpday.go to match", file, re)
			}
		}
	}
	// the open lesson's stages and what the site can show of them (openLessonDone)
	quoted := make([]string, len(openSteps))
	for n, st := range openSteps {
		quoted[n] = strconv.Quote(st)
	}
	if !strings.Contains(rules, "open: ["+strings.Join(quoted, ", ")+"]") {
		t.Error("RULE_STEPS.open in rules.js differs from openSteps in mcpday.go")
	}
	for _, re := range []string{`/telegram|instagram|guruhga/i`, `/bayonnoma|imzo|tizimga|yuklan|yukla/i`, `/o.tildi|o.tkazildi|o.tdi/i`, `/rejalash|e.lon/i`, `/rad|bekor/i`} {
		if !strings.Contains(read("lib/openlessons.js"), re) {
			t.Errorf("openlessons.js no longer has %s; update stageKind in mcpday.go to match", re)
		}
	}
	if !strings.Contains(read("lib/ustama.js"), fmt.Sprintf("const DUE_DAY = %d;", bonusDueDay)) {
		t.Error("DUE_DAY in ustama.js differs from bonusDueDay in mcpday.go")
	}
	if !strings.Contains(read("app.js"), fmt.Sprintf("DOC_FRESH_DAYS = %d", docFreshDays)) {
		t.Error("DOC_FRESH_DAYS differs")
	}
}

func newTestServer(t *testing.T, h *Server) *httptest.Server {
	srv := httptest.NewServer(h)
	t.Cleanup(srv.Close)
	return srv
}

// the bonus items are due by the 20th: the alert three days before, a quiet line once it has passed
// The year's personal plan has no near deadline: it waits under "keyinroq", in both tools.
func TestMissingWorkPlanIsNotUrgent(t *testing.T) {
	e, db := newMCPEnv(t, testToken)
	seed(t, db)
	for _, tool := range []string{"bugun", "kutayotgan"} {
		out, _ := e.tool(tool, nil)
		found := false
		for _, x := range out["kutayotgan"].([]any) {
			task := x.(map[string]any)
			if task["matn"] != "Shaxsiy ish rejasi yaratilmagan (2026-2027 o'quv yili)" {
				continue
			}
			found = true
			if task["daraja"] != "keyinroq" || task["havola"] != "https://digital.oxu.uz/shaxsiy_ish_reja/reja.asp" {
				t.Errorf("%s: %v", tool, task)
			}
		}
		if !found {
			t.Errorf("%s does not list the missing plan", tool)
		}
	}
}

func TestBonusDueBy20th(t *testing.T) {
	data := &oxu.Data{Periods: []oxu.KPIPeriod{{Label: "2026 — Dekabr", Items: []oxu.KPIItem{
		{Title: "Ochiq dars o'tkazish", Max: "5", Min: "0"}, {Title: "Rektor ustamasi", Max: "15", Min: "0"},
	}}}}
	for _, c := range []struct{ day, want, level string }{
		{"2026-12-05", "Ustama: 1 ta band ochiq, 20-dekabrgacha 15 kun", "keyinroq"},
		{"2026-12-15", "Ustama: 1 ta band ochiq, 20-dekabrgacha 5 kun", "shoshilinch"},
		{"2026-12-18", "Ustama muddati 2 kundan keyin (20-dekabr): 1 ta band ochiq", "shoshilinch"},
		{"2026-12-19", "Ustama muddati ertaga (20-dekabr): 1 ta band ochiq", "shoshilinch"},
		{"2026-12-20", "Ustama muddati bugun (20-dekabr): 1 ta band ochiq", "shoshilinch"},
		{"2026-12-24", "Ustama: 20-dekabr muddati o'tdi, 1 ta band ochiq qoldi", "keyinroq"},
	} {
		in := &dayInputs{t: c.day, now: "09:00", data: data}
		found := false
		for _, task := range in.pending(pendingInputs{}) {
			if task.Bolim != "Ustama" {
				continue
			}
			found = true
			if task.Matn != c.want || task.Daraja != c.level {
				t.Errorf("%s: got %q (%s), want %q (%s)", c.day, task.Matn, task.Daraja, c.want, c.level)
			}
		}
		if !found {
			t.Errorf("%s: no Ustama line", c.day)
		}
	}
	if got := bonusDue("2026-01-03"); got != "20-yanvar" {
		t.Errorf("bonusDue = %q", got)
	}
}

// The open lesson's stages are each ticked on their own: the item is open until all seven are done, the
// teacher's ticks and what the site shows (held, its report) together, as the Ustama page counts it.
func TestBonusOpenLessonStagesOneByOne(t *testing.T) {
	const open = "Ochiq dars o'tkazish"
	data := &oxu.Data{Periods: []oxu.KPIPeriod{{Label: "2026 — Dekabr", Items: []oxu.KPIItem{{Title: open, Max: "5", Min: "0"}}}},
		Open: []oxu.OpenLesson{{Date: "2026-12-10", Para: "3", Status: "Tasdiqlangan"}}}
	bits := func(b int) *int { return &b }
	count := func(rows []store.KPIProgress, written bool) int {
		data.Open[0].Written = written
		n, _ := (&dayInputs{t: "2026-12-15", now: "09:00", data: data}).bonusOpen(pendingInputs{progress: rows})
		return n
	}
	// an older row: its first four stages, 4/7, open
	if n := count([]store.KPIProgress{{Period: "2026-12", Item: open, Step: 4}}, false); n != 1 {
		t.Errorf("4/7: %d open, want 1", n)
	}
	// stage 7 ticked alone on top: 5/7, still open
	if n := count([]store.KPIProgress{{Period: "2026-12", Item: open, Step: 5, Stages: bits(0b1001111)}}, false); n != 1 {
		t.Errorf("5/7: %d open, want 1", n)
	}
	// the teacher's observer, video and Telegram ticks, and the site's held lesson and written report: all seven
	if n := count([]store.KPIProgress{{Period: "2026-12", Item: open, Step: 3, Stages: bits(0b1000110)}}, true); n != 0 {
		t.Errorf("7/7 with the site: %d open, want 0", n)
	}
	// without the report the three report stages are missing
	if n := count([]store.KPIProgress{{Period: "2026-12", Item: open, Step: 3, Stages: bits(0b1000110)}}, false); n != 1 {
		t.Errorf("4/7 without the report: %d open, want 1", n)
	}
	// put aside this month: not open, whatever its stages
	if n := count([]store.KPIProgress{{Period: "2026-12", Item: open, Step: -1}}, false); n != 0 {
		t.Errorf("skipped: %d open, want 0", n)
	}
}

// bonusOpen reads the items as the Ustama page does (Ustama.effectiveMarks and ustamaOpen in ustama.js):
// last month's article covers this one, the LMS item is approved on the site or not at all, and the
// mentor lessons cannot be put aside.
func TestBonusOpenFollowsItemRules(t *testing.T) {
	item := func(title string) oxu.KPIItem { return oxu.KPIItem{Title: title, Max: "5", Min: "0"} }
	const (
		article = "Maqola"
		lms     = "LMS dasturi uchun sifatli video kontentlar"
		mentor  = "(Ustoz-shogirt) talaba shaxsiy rivojlanishi/O'qituvchilar o'rtasida ustoz-shogird hamkorligi"
		nb      = "NB platforma uchun kontentlar"
	)
	module := func(state string) []oxu.LMSModule {
		return []oxu.LMSModule{{ID: "1", Title: "Fan (S1-ATT-24) (5-semestr)", State: "faol", Plan: "1", TopicList: []oxu.LMSTopic{{N: "1", State: state, Video: true}}},
			// next semester's module does not count
			{ID: "2", Title: "Fan (kechki) K1-ATT-25 4-semestr", State: "draft", TopicList: []oxu.LMSTopic{{N: "1", State: "draft"}}}}
	}
	data := &oxu.Data{
		Periods: []oxu.KPIPeriod{{Label: "2026 — Noyabr", Items: []oxu.KPIItem{item("Ochiq dars"), item(article), item(lms), item(mentor), item(nb), {Title: "Ochiq dars (jarima)", Max: "0", Min: "-5"}}}},
		KPI:     &oxu.KPI{Papers: []oxu.Paper{{Title: "B", Band: "Mahalliy OAK maqola", Date: "2026-11-24", Status: "Tasdiqlandi"}}},
		LMS:     &oxu.LMS{Modules: module("approved")},
	}
	in := &dayInputs{t: "2026-12-13", now: "09:00", data: data}
	p := pendingInputs{progress: []store.KPIProgress{{Period: "2026-12", Item: mentor, Step: -1}, {Period: "2026-12", Item: nb, Step: -1}}}
	if n, _ := in.bonusOpen(p); n != 2 { // the open lesson and the mentor lessons
		t.Errorf("approved LMS, November article: %d open, want 2", n)
	}
	data.LMS.Modules = module("review")
	p.marks = []store.KPIMark{{Period: "2026-12", Item: lms}}
	if n, _ := in.bonusOpen(p); n != 3 {
		t.Errorf("LMS waiting for approval, ticked by hand: %d open, want 3", n)
	}
	in.t = "2027-01-05"
	p.marks = nil
	if n, _ := in.bonusOpen(p); n != 5 { // January: the November article no longer counts, and nothing is skipped
		t.Errorf("January: %d open, want 5", n)
	}
}

// the open lesson report is needed for this month's bonus only (reportDue in openlessons.js)
func TestOpenLessonReportThisMonthOnly(t *testing.T) {
	data := &oxu.Data{Open: []oxu.OpenLesson{
		{Date: "2026-12-10", Para: "3", Subject: "Algoritmlash", Group: "2-ATT-25", Status: "Tasdiqlangan"},
		{Date: "2026-11-23", Para: "7", Subject: "Algoritmlash", Group: "K4-ATT-25", Status: "Tasdiqlangan"},
	}}
	for _, c := range []struct{ day, want string }{
		{"2026-12-12", "Ochiq dars bayonnomasi yozilmagan: 1 ta"},
		{"2027-01-05", ""},
	} {
		in := &dayInputs{t: c.day, now: "09:00", data: data}
		got := ""
		for _, task := range in.pending(pendingInputs{}) {
			if strings.HasPrefix(task.Matn, "Ochiq dars bayonnomasi") {
				got = task.Matn
				if len(task.Tafsilot) != 1 || !strings.HasPrefix(task.Tafsilot[0], "2026-12-10") {
					t.Errorf("%s: details %v", c.day, task.Tafsilot)
				}
			}
		}
		if got != c.want {
			t.Errorf("%s: got %q, want %q", c.day, got, c.want)
		}
	}
}

// An independent-study (mustaqil ta'lim) para has no attendance: the site still lists it as unsaved, but it
// is not missing, not counted and not the lesson to go to. It stays in the day as what it is.
func TestMCPIndependentStudyHasNoAttendance(t *testing.T) {
	e, db := newMCPEnv(t, testToken)
	seed(t, db)
	raw, _, err := db.Oxu()
	if err != nil {
		t.Fatal(err)
	}
	var data oxu.Data
	if err := json.Unmarshal(raw, &data); err != nil {
		t.Fatal(err)
	}
	// the site's words, as synced on 2026-12-14: Turi "Mustaqil talim"
	self := func(date, para string) oxu.Lesson {
		return oxu.Lesson{Date: date, Para: para, Subject: "Ma`lumotlar tuzilmasi va algoritmlar", Type: "Mustaqil talim", Group: "K4-ATT-25", Room: "4-o'quv bino, 404-ma`ruzalar xonasi"}
	}
	data.Lessons = append(data.Lessons, self("2026-12-10", "2"))
	data.Unsaved = append(data.Unsaved, self("2026-12-07", "7"), self("2026-12-10", "2"))
	raw, _ = json.Marshal(data)
	if err := db.SaveOxu(raw); err != nil {
		t.Fatal(err)
	}

	out, body := e.tool("bugun", nil)
	today := lessonsByPara(t, out["darslar"])
	if l := today[2]; l == nil || l["davomat"] != "mustaqil ta'lim" || l["turi"] != "Mustaqil talim" {
		t.Errorf("para 2, independent study, stays in the day without attendance: %v", l)
	}
	if next := out["keyingi_dars"].(map[string]any); next["para"].(float64) != 4 {
		t.Errorf("next lesson: %v", next)
	}
	if !strings.Contains(body, "Davomat olinmagan: 5 ta dars (2-ATT-25: 4, saytda: 1)") {
		t.Errorf("independent study counted as missing attendance:\n%s", body)
	}
	if strings.Contains(body, "Ma`lumotlar tuzilmasi va algoritmlar, K4-ATT-25\"") {
		t.Errorf("independent study listed as a gap:\n%s", body)
	}
	out, body = e.tool("kutayotgan", nil)
	if !strings.Contains(body, "saytda: 1)") || strings.Contains(body, "2026-12-07 (dushanba), 7-para") {
		t.Errorf("Kutayotgan:\n%s", body)
	}
	_ = out
}

// The next lesson is never an independent-study para: nothing is taken or taught in it.
func TestNextSkipsIndependentStudy(t *testing.T) {
	now := time.Date(2026, 12, 14, 15, 0, 0, 0, store.Tashkent())
	data := &oxu.Data{Lessons: []oxu.Lesson{
		{Date: "2026-12-14", Para: "7", Subject: "Ma`lumotlar tuzilmasi va algoritmlar", Type: "Mustaqil talim", Group: "K4-ATT-25"},
		{Date: "2026-12-16", Para: "6", Subject: "Ma`lumotlar tuzilmasi va algoritmlar", Type: "Ma`ruza", Group: "K4-ATT-25"},
	}}
	in := newDayInputs(now, data, nil, nil, nil, store.Semester{Start: "2027-02-01"}) // the course has no lessons yet
	if next := in.next(); next == nil || next.Sana != "2026-12-16" || next.Para != 6 {
		t.Fatalf("next: %+v", next)
	}
}
