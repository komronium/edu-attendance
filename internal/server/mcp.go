package server

// A read-only MCP server (Model Context Protocol, the streamable HTTP transport) so an assistant such as a
// Claude custom connector can read the day without the password: Bugun, Kutayotgan, the timetable and the
// notifications. It has no tool that writes, and no student's name leaves it, only counts.
//
// It is off unless a token is configured (ATTENDANCE_MCP_TOKEN). The token is either the last part of the
// address, POST /mcp/<token>, for clients that take only a URL (Claude's custom connectors), or a bearer
// token on POST /mcp. Each request is answered on its own: no session, no server-sent events.

import (
	"bytes"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"attendance/internal/oxu"
	"attendance/internal/store"
)

// MinMCPToken is the shortest token accepted: `attendance mcp-token` makes 43 characters.
const MinMCPToken = 32

const maxMCPBody = 64 << 10

// protocol versions this server speaks; the client's own is echoed when it is one of them
var mcpVersions = []string{"2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"}

func isMCPPath(p string) bool { return p == "/mcp" || strings.HasPrefix(p, "/mcp/") }

// logPath keeps a token in the address out of the log.
func logPath(p string) string {
	if strings.HasPrefix(p, "/mcp/") {
		return "/mcp/…"
	}
	return p
}

func sameSecret(a, b string) bool {
	x, y := sha256.Sum256([]byte(a)), sha256.Sum256([]byte(b))
	return subtle.ConstantTimeCompare(x[:], y[:]) == 1
}

// mcpAuthed reports whether the request carries the token, in the address or as a bearer token.
func (s *Server) mcpAuthed(r *http.Request) bool {
	want := s.cfg.MCPToken
	if len(want) < MinMCPToken {
		return false
	}
	if tok, ok := strings.CutPrefix(r.URL.Path, "/mcp/"); ok {
		return sameSecret(tok, want)
	}
	if h, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer "); ok {
		return sameSecret(strings.TrimSpace(h), want)
	}
	return false
}

func (s *Server) mcp(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	// off, or the wrong token: the same answer as an address that does not exist
	if !s.mcpAuthed(r) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "topilmadi"})
		return
	}
	// a browser page (the only kind of client that sends Origin) has no business here: DNS rebinding
	if r.Header.Get("Origin") != "" {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "ruxsat yo'q"})
		return
	}
	if r.Method != http.MethodPost {
		// no server-sent event stream and no session to end
		w.Header().Set("Allow", "POST")
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "faqat POST"})
		return
	}
	raw, err := io.ReadAll(io.LimitReader(r.Body, maxMCPBody+1))
	if err != nil || len(raw) > maxMCPBody {
		writeJSON(w, http.StatusRequestEntityTooLarge, rpcError(nil, -32600, "so'rov juda katta"))
		return
	}
	raw = bytes.TrimSpace(raw)
	if len(raw) > 0 && raw[0] == '[' { // a batch (protocol 2025-03-26)
		var batch []json.RawMessage
		if json.Unmarshal(raw, &batch) != nil || len(batch) == 0 || len(batch) > 20 {
			writeJSON(w, http.StatusBadRequest, rpcError(nil, -32700, "parse error"))
			return
		}
		var out []any
		for _, m := range batch {
			if res := s.rpc(r, m); res != nil {
				out = append(out, res)
			}
		}
		if out == nil {
			w.WriteHeader(http.StatusAccepted)
			return
		}
		writeJSONFor(w, r, http.StatusOK, out)
		return
	}
	res := s.rpc(r, raw)
	if res == nil { // a notification or a response: nothing to answer
		w.WriteHeader(http.StatusAccepted)
		return
	}
	writeJSONFor(w, r, http.StatusOK, res)
}

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  any             `json:"result,omitempty"`
	Error   *rpcErr         `json:"error,omitempty"`
}

type rpcErr struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func rpcError(id json.RawMessage, code int, msg string) rpcResponse {
	if id == nil {
		id = json.RawMessage("null")
	}
	return rpcResponse{JSONRPC: "2.0", ID: id, Error: &rpcErr{Code: code, Message: msg}}
}

// rpc answers one message; nil for a notification or a client's response, which get no answer.
func (s *Server) rpc(r *http.Request, raw json.RawMessage) any {
	var req rpcRequest
	if err := json.Unmarshal(raw, &req); err != nil {
		return rpcError(nil, -32700, "parse error")
	}
	if req.Method == "" { // a response to something we never ask
		return nil
	}
	notification := len(req.ID) == 0 || string(req.ID) == "null"
	if req.JSONRPC != "2.0" {
		if notification {
			return nil
		}
		return rpcError(req.ID, -32600, "invalid request")
	}
	if notification {
		return nil
	}
	ok := func(v any) any { return rpcResponse{JSONRPC: "2.0", ID: req.ID, Result: v} }
	switch req.Method {
	case "initialize":
		var p struct {
			ProtocolVersion string `json:"protocolVersion"`
		}
		json.Unmarshal(req.Params, &p)
		version := mcpVersions[1] // the one most clients speak
		for _, v := range mcpVersions {
			if v == p.ProtocolVersion {
				version = v
			}
		}
		return ok(map[string]any{
			"protocolVersion": version,
			"capabilities":    map[string]any{"tools": map[string]any{"listChanged": false}},
			"serverInfo":      map[string]any{"name": "edu-attendance", "title": "ustoz · davomat", "version": s.cfg.Version},
			"instructions": "O'qituvchining shaxsiy ish maydoni (davomat.lidersement.uz) ma'lumotlari, faqat o'qish uchun. " +
				"Kun boshida `bugun` bilan bugungi darslar, keyingi dars va Kutayotgan ro'yxatini oling; haftani `jadval` beradi. " +
				"Vaqtlar Toshkent vaqti (UTC+5). Talabalar ismi berilmaydi, faqat sonlar. Hech narsani o'zgartirib bo'lmaydi: " +
				"davomat va reja ilovaning o'zida, universitet yozuvlari digital.oxu.uz da kiritiladi.",
		})
	case "ping":
		return ok(map[string]any{})
	case "tools/list":
		return ok(map[string]any{"tools": mcpTools})
	case "tools/call":
		var p struct {
			Name      string         `json:"name"`
			Arguments map[string]any `json:"arguments"`
		}
		if err := json.Unmarshal(req.Params, &p); err != nil {
			return rpcError(req.ID, -32602, "invalid params")
		}
		out, err := s.callTool(p.Name, p.Arguments)
		var unknown errUnknownTool
		switch {
		case errors.As(err, &unknown):
			return rpcError(req.ID, -32602, "unknown tool: "+p.Name)
		case err != nil:
			var verr *store.ValidationError
			msg := "ichki xato"
			if errors.As(err, &verr) {
				msg = verr.Msg
			} else {
				slog.Error("mcp tool", "tool", p.Name, "err", err)
			}
			return ok(map[string]any{"isError": true, "content": []any{map[string]string{"type": "text", "text": msg}}})
		}
		text, _ := json.MarshalIndent(out, "", " ")
		return ok(map[string]any{"content": []any{map[string]string{"type": "text", "text": string(text)}}, "structuredContent": out})
	}
	return rpcError(req.ID, -32601, "method not found: "+req.Method)
}

type errUnknownTool struct{}

func (errUnknownTool) Error() string { return "unknown tool" }

var readOnly = map[string]any{"readOnlyHint": true, "destructiveHint": false, "idempotentHint": true, "openWorldHint": false}

func schema(props map[string]any) map[string]any {
	return map[string]any{"type": "object", "properties": props, "additionalProperties": false}
}

var dateArg = map[string]any{"type": "string", "pattern": `^\d{4}-\d{2}-\d{2}$`}

func describe(base map[string]any, desc string) map[string]any {
	out := map[string]any{"description": desc}
	for k, v := range base {
		out[k] = v
	}
	return out
}

var mcpTools = []map[string]any{
	{
		"name": "bugun", "title": "Bugun",
		"description": "Bugungi (yoki berilgan sanadagi) darslar: vaqti, fan, guruh, xona, davomat holati (olingan, olinmagan, tugatilmagan, noma'lum, hozir, kutilmoqda; mustaqil ta'lim parasida davomat olinmaydi) va dars rejasi; " +
			"ertangi darslar, hozirgi yoki keyingi dars, Kutayotgan ro'yxati va ma'lumot qanchalik yangi ekani. Ertalabki xulosa uchun bitta chaqiruv yetadi.",
		"inputSchema": schema(map[string]any{"sana": describe(dateArg, "YYYY-MM-DD, Toshkent bo'yicha; berilmasa bugun")}),
		"annotations": readOnly,
	},
	{
		"name": "kutayotgan", "title": "Kutayotgan",
		"description": "Ilovaning Kutayotgan ro'yxati: davomat olinmagan darslar, ustma-ust darslar, rejasiz darslar, ustama muddati, sinxronlash muammosi, bildirishnomalar, qarzlar, " +
			"ochiq dars bayonnomasi, yangi hujjatlar. Avval shoshilinchlari. Yuklama sur'ati va LMS vazifalari bu ro'yxatga kirmaydi.",
		"inputSchema": schema(map[string]any{}),
		"annotations": readOnly,
	},
	{
		"name": "jadval", "title": "Dars jadvali",
		"description": "Sanalar oralig'idagi darslar (ko'pi bilan 62 kun) davomat va reja holati bilan, hamda ustma-ust tushgan paralar. Berilmasa joriy hafta (dushanbadan yakshanbagacha).",
		"inputSchema": schema(map[string]any{
			"dan":   describe(dateArg, "boshlanish sanasi, YYYY-MM-DD"),
			"gacha": describe(dateArg, "oxirgi sana, YYYY-MM-DD (shu kun ham kiradi)"),
		}),
		"annotations": readOnly,
	},
	{
		"name": "bildirishnomalar", "title": "Bildirishnomalar",
		"description": "Sinxronlashdan chiqqan bildirishnomalar (jadval o'zgarishi, saqlanmagan davomat), yangisi birinchi. O'qilgan deb belgilamaydi.",
		"inputSchema": schema(map[string]any{
			"soni":            map[string]any{"type": "integer", "minimum": 1, "maximum": 100, "description": "nechta (standart 20)"},
			"faqat_oqilmagan": map[string]any{"type": "boolean", "description": "faqat o'qilmaganlari"},
		}),
		"annotations": readOnly,
	},
}

func (s *Server) now() time.Time {
	n := time.Now
	if s.cfg.Now != nil {
		n = s.cfg.Now
	}
	return n().In(store.Tashkent())
}

func dateParam(args map[string]any, key string) (string, bool, error) {
	v, ok := args[key]
	if !ok || v == nil || v == "" {
		return "", false, nil
	}
	str, _ := v.(string)
	if _, good := parseDay(str); !good {
		return "", false, &store.ValidationError{Msg: key + ": sana YYYY-MM-DD ko'rinishida bo'lishi kerak"}
	}
	return str, true, nil
}

func unixISO(at float64) any {
	if at <= 0 {
		return nil
	}
	return time.Unix(int64(at), 0).In(store.Tashkent()).Format(time.RFC3339)
}

// day reads everything the tools compute from.
func (s *Server) day() (*dayInputs, error) {
	db := s.cfg.Store
	var data *oxu.Data
	if raw, _ := s.sync.Snapshot(); raw != nil {
		data = &oxu.Data{}
		if err := json.Unmarshal(raw, data); err != nil {
			return nil, err
		}
	}
	sessions, err := db.Sessions()
	if err != nil {
		return nil, err
	}
	cancelled, err := db.CancelledLessons()
	if err != nil {
		return nil, err
	}
	plans, err := db.LessonPlans()
	if err != nil {
		return nil, err
	}
	sem, err := db.Semester()
	if err != nil {
		return nil, err
	}
	return newDayInputs(s.now(), data, sessions, cancelled, plans, sem), nil
}

func (s *Server) pendingList(in *dayInputs) ([]mcpTask, error) {
	db := s.cfg.Store
	p := pendingInputs{syncState: s.sync.Status().State}
	notes, err := db.Notifications()
	if err != nil {
		return nil, err
	}
	for _, n := range notes {
		if n.ReadAt == nil {
			p.unread++
		}
	}
	if p.debts, err = db.Retakes(); err != nil {
		return nil, err
	}
	if p.students, err = db.Students(); err != nil {
		return nil, err
	}
	if p.works, err = db.KPIWorks(); err != nil {
		return nil, err
	}
	if p.steps, err = db.KPISteps(); err != nil {
		return nil, err
	}
	if p.marks, err = db.KPIMarks(); err != nil {
		return nil, err
	}
	if p.progress, err = db.KPIProgress(); err != nil {
		return nil, err
	}
	return in.pending(p), nil
}

// freshness says how old the synced part is, so a reader does not take a stale timetable for today's.
func (s *Server) freshness(in *dayInputs) map[string]any {
	_, at := s.sync.Snapshot()
	out := map[string]any{"sinxron_holati": s.sync.Status().State, "oxirgi_sinxron": unixISO(at)}
	if in.data != nil {
		out["jadval_oqilgan"] = unixISO(in.data.Fetched["lessons"])
		out["saqlanmaganlar_oqilgan"] = unixISO(in.data.Fetched["unsaved"])
	}
	return out
}

func (s *Server) callTool(name string, args map[string]any) (any, error) {
	switch name {
	case "bugun":
		in, err := s.day()
		if err != nil {
			return nil, err
		}
		date, given, err := dateParam(args, "sana")
		if err != nil {
			return nil, err
		}
		if !given {
			date = in.t
		}
		tasks, err := s.pendingList(in)
		if err != nil {
			return nil, err
		}
		out := map[string]any{
			"sana": date, "hafta_kuni": uzWeekdays[weekdayOf(date)], "hozir": in.t + " " + in.now,
			"darslar": in.lessons([]string{date}), "ertaga": in.lessons([]string{shiftDay(date, 1)}),
			"keyingi_dars": in.next(), "kutayotgan": tasks, "malumot": s.freshness(in),
		}
		return out, nil
	case "kutayotgan":
		in, err := s.day()
		if err != nil {
			return nil, err
		}
		tasks, err := s.pendingList(in)
		if err != nil {
			return nil, err
		}
		return map[string]any{"hozir": in.t + " " + in.now, "kutayotgan": tasks, "malumot": s.freshness(in)}, nil
	case "jadval":
		in, err := s.day()
		if err != nil {
			return nil, err
		}
		from, hasFrom, err := dateParam(args, "dan")
		if err != nil {
			return nil, err
		}
		to, hasTo, err := dateParam(args, "gacha")
		if err != nil {
			return nil, err
		}
		if !hasFrom {
			from = in.t
			for weekdayOf(from) != time.Monday {
				from = shiftDay(from, -1)
			}
			if hasTo && to < from {
				from = to
			}
		}
		if !hasTo {
			to = shiftDay(from, 6)
		}
		a, _ := parseDay(from)
		b, _ := parseDay(to)
		n := int(b.Sub(a).Hours()/24) + 1
		if n < 1 || n > 62 {
			return nil, &store.ValidationError{Msg: "oraliq 1 kundan 62 kungacha bo'lishi kerak"}
		}
		days := daysFrom(from, n)
		return map[string]any{"dan": from, "gacha": to, "hozir": in.t + " " + in.now, "darslar": in.lessons(days),
			"ustma_ust": in.clashes(in.entriesFor(days)), "malumot": s.freshness(in)}, nil
	case "bildirishnomalar":
		limitN := 20
		if v, ok := args["soni"].(float64); ok {
			if v < 1 || v > 100 || v != float64(int(v)) {
				return nil, &store.ValidationError{Msg: "soni 1 dan 100 gacha butun son bo'lishi kerak"}
			}
			limitN = int(v)
		}
		onlyUnread, _ := args["faqat_oqilmagan"].(bool)
		notes, err := s.cfg.Store.Notifications()
		if err != nil {
			return nil, err
		}
		items := []map[string]any{}
		unread := 0
		for _, n := range notes {
			if n.ReadAt == nil {
				unread++
			}
			if (onlyUnread && n.ReadAt != nil) || len(items) >= limitN {
				continue
			}
			items = append(items, map[string]any{"vaqt": unixISO(n.CreatedAt), "turi": n.Kind, "sarlavha": n.Title, "matn": n.Body, "oqilgan": n.ReadAt != nil})
		}
		return map[string]any{"oqilmagan": unread, "bildirishnomalar": items}, nil
	}
	return nil, errUnknownTool{}
}
