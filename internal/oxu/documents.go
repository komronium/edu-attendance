package oxu

import (
	"context"
	"errors"
	"net/url"
	"regexp"
	"strings"

	"golang.org/x/net/html"
)

// Document is one of the documents the site addresses to the teacher ("Menga daxldor hujjatlar"):
// orders, warnings and the like.
type Document struct {
	ID   string `json:"id"`
	Type string `json:"type"`
	Name string `json:"name"`
	Date string `json:"date"` // YYYY-MM-DD, or empty when the site's date cannot be read
	Note string `json:"note,omitempty"`
}

const documentsPage = "/menga_daxldor_hujjatlar.asp"

func (c *Client) documents(ctx context.Context) ([]Document, error) {
	doc, err := c.page(ctx, documentsPage)
	if err != nil {
		return nil, err
	}
	list, ok := parseDocuments(doc)
	if !ok {
		return nil, errors.New("hujjatlar jadvali topilmadi")
	}
	return list, nil
}

var dmyRe = regexp.MustCompile(`^(\d{1,2})\.(\d{1,2})\.(\d{4})`)

// isoDate turns the site's "01.12.2025 17:09:12" or "30.08.2024" into "2025-12-01".
func isoDate(s string) string {
	m := dmyRe.FindStringSubmatch(strings.TrimSpace(s))
	if m == nil {
		return ""
	}
	pad := func(v string) string {
		if len(v) == 1 {
			return "0" + v
		}
		return v
	}
	return m[3] + "-" + pad(m[2]) + "-" + pad(m[1])
}

// parseDocuments reads the table with "Hujjat turi" and "Hujjat nomi" columns, by column name; the
// site repeats its header as a footer row, which is skipped.
func parseDocuments(doc *html.Node) ([]Document, bool) {
	for _, tbl := range byTag(doc, "table") {
		rows := byTag(tbl, "tr")
		if len(rows) == 0 {
			continue
		}
		col := map[string]int{}
		for i, cell := range cells(rows[0]) {
			col[text(cell)] = i
		}
		ti, ok1 := col["Hujjat turi"]
		ni, ok2 := col["Hujjat nomi"]
		if !ok1 || !ok2 {
			continue
		}
		out := []Document{}
		for _, r := range rows[1:] {
			cs := cells(r)
			get := func(name string) string {
				if i, k := col[name]; k && i < len(cs) {
					return text(cs[i])
				}
				return ""
			}
			if len(cs) <= ni || text(cs[ti]) == "Hujjat turi" || text(cs[ni]) == "" {
				continue
			}
			d := Document{ID: get("id"), Type: text(cs[ti]), Name: text(cs[ni]), Date: isoDate(get("Q`oshilgan vaqti")), Note: get("Izoh")}
			if d.ID == "" {
				for _, a := range byTag(cs[ni], "a") {
					if u, err := url.Parse(attr(a, "href")); err == nil {
						d.ID = u.Query().Get("id")
					}
				}
			}
			out = append(out, d)
		}
		return out, true
	}
	return nil, false
}

func cells(tr *html.Node) []*html.Node {
	out := []*html.Node{}
	for c := tr.FirstChild; c != nil; c = c.NextSibling {
		if c.Type == html.ElementNode && (c.Data == "td" || c.Data == "th") {
			out = append(out, c)
		}
	}
	return out
}
