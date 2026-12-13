package server

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"

	"attendance/internal/auth"
	"attendance/internal/store"
)

// pwaServer is a server with the real web files and a password, so nothing is open by default.
func pwaServer(t *testing.T, web fstest.MapFS) *Server {
	t.Helper()
	db, err := store.Open(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	path := filepath.Join(t.TempDir(), "auth.json")
	if err := auth.Create(path, "parol-123"); err != nil {
		t.Fatal(err)
	}
	a, err := auth.Load(path)
	if err != nil {
		t.Fatal(err)
	}
	if web == nil {
		web = fstest.MapFS{}
		for _, p := range []string{"index.html", "app.js", "sw.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-192.png", "icons/maskable-512.png"} {
			body, err := os.ReadFile(filepath.Join("..", "..", "web", p))
			if err != nil {
				t.Fatal(err)
			}
			web[p] = &fstest.MapFile{Data: body}
		}
	}
	s, err := New(Config{Store: db, Auth: a, Web: web})
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func TestInstallFilesOpenWithoutLogin(t *testing.T) {
	s := pwaServer(t, nil)
	for path, ctype := range map[string]string{
		"/manifest.webmanifest": "application/manifest+json", "/sw.js": "javascript",
		"/icons/icon-192.png": "image/png", "/icons/icon-512.png": "image/png", "/icons/maskable-192.png": "image/png", "/icons/maskable-512.png": "image/png",
	} {
		w := request(s, "GET", path, "", "")
		if w.Code != 200 || !strings.Contains(w.Header().Get("Content-Type"), ctype) {
			t.Errorf("%s without login: %d %q, want 200 %s", path, w.Code, w.Header().Get("Content-Type"), ctype)
		}
	}
	if w := request(s, "GET", "/sw.js", "", ""); strings.Contains(w.Body.String(), "__CACHE_VERSION__") || w.Header().Get("Cache-Control") != "no-cache" {
		t.Errorf("sw.js: the cache is not named by the version, or the file may be cached (%q)", w.Header().Get("Cache-Control"))
	}
}

func TestNothingElseOpensWithoutLogin(t *testing.T) {
	s := pwaServer(t, nil)
	if w := request(s, "GET", "/api/day", "", ""); w.Code != 401 {
		t.Errorf("/api without login: %d, want 401", w.Code)
	}
	for _, path := range []string{"/", "/index.html", "/app.js", "/icons/", "/icons/other.png", "/sw.js/x", "/manifest.webmanifest.bak"} {
		if w := request(s, "GET", path, "", ""); w.Code != 303 || w.Header().Get("Location") != "/login" {
			t.Errorf("%s without login: %d to %q, want 303 to /login", path, w.Code, w.Header().Get("Location"))
		}
	}
}

func TestCSPAllowsOnlyTheManifestAndTheWorkerMore(t *testing.T) {
	csp := request(pwaServer(t, nil), "GET", "/login", "", "").Header().Get("Content-Security-Policy")
	for _, want := range []string{"default-src 'none'", "script-src 'self';", "manifest-src 'self'", "worker-src 'self'", "frame-ancestors 'none'"} {
		if !strings.Contains(csp, want) {
			t.Errorf("CSP has no %q: %s", want, csp)
		}
	}
	if strings.Contains(csp, "unsafe") || strings.Contains(csp, "*") {
		t.Errorf("CSP was loosened: %s", csp)
	}
}

func TestANewVersionNamesANewCache(t *testing.T) {
	sw := []byte(`const CACHE = "ustoz-__CACHE_VERSION__";`)
	a := pwaServer(t, fstest.MapFS{"index.html": {Data: []byte("x")}, "app.js": {Data: []byte("1")}, "sw.js": {Data: sw}})
	b := pwaServer(t, fstest.MapFS{"index.html": {Data: []byte("x")}, "app.js": {Data: []byte("2")}, "sw.js": {Data: sw}})
	if string(a.assets["sw.js"].body) == string(b.assets["sw.js"].body) {
		t.Error("a changed app.js kept the same cache name")
	}
}
