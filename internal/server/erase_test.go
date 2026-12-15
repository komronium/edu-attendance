package server

import (
	"fmt"
	"strings"
	"testing"
)

// The archived student with the one debt goes: the API, Kutayotgan and the MCP day stop counting them.
func TestEraseStudentAPI(t *testing.T) {
	e, db := newMCPEnv(t, testToken)
	seed(t, db)
	e.login()
	students, err := db.Students()
	if err != nil {
		t.Fatal(err)
	}
	ali := fmt.Sprintf("/api/students/%d", students[0].ID)
	const right = `{"name":"Aliyev Valijon"}`
	debt := func(tool string) bool {
		_, body := e.tool(tool, nil)
		return strings.Contains(body, "1 ta qarz topshirilmagan")
	}

	if status, out := e.api("DELETE", ali, right); status != 400 || out["error"] != "faqat arxivdagi talabani butunlay o'chirish mumkin" {
		t.Fatalf("active student: %d %v", status, out)
	}
	e.api("PATCH", ali, `{"active":false}`)
	for _, wrong := range []string{"", `{}`, `{"name":"Aliyev"}`} {
		if status, out := e.api("DELETE", ali, wrong); status != 400 || out["field"] != "name" {
			t.Fatalf("wrong name %q: %d %v", wrong, status, out)
		}
	}
	if res, _ := e.do("DELETE", ali, right); res.StatusCode != 401 && res.StatusCode != 403 {
		t.Fatalf("without a session: %d", res.StatusCode)
	}
	for _, tool := range []string{"bugun", "kutayotgan"} {
		if !debt(tool) {
			t.Fatalf("%s does not count the debt before the erase", tool)
		}
	}

	if status, out := e.api("DELETE", ali, right); status != 200 || out["ok"] != true {
		t.Fatalf("erase: %d %v", status, out)
	}
	if status, _ := e.api("GET", ali, ""); status != 404 {
		t.Fatalf("erased student opens: %d", status)
	}
	if status, _ := e.api("DELETE", ali, right); status != 404 {
		t.Fatalf("erasing twice: %d", status)
	}
	if _, out := e.api("GET", "/api/retakes", ""); out["missed"] != 0.0 {
		t.Fatalf("debts: %v", out)
	}
	for _, tool := range []string{"bugun", "kutayotgan"} {
		if debt(tool) {
			t.Fatalf("%s still counts the erased student's debt", tool)
		}
	}
}
