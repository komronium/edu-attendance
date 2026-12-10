package oxu

import (
	"context"
	"errors"
	"strings"

	"golang.org/x/net/html"
)

// OpenLesson is one announced open, visiting or binary lesson ("Ochiq, sayyor, binar dars e'loni").
type OpenLesson struct {
	Code    string `json:"code"`
	Type    string `json:"type"` // "Ochiq dars", "Maxsus kurslar uchun ochiq dars", ...
	Date    string `json:"date"` // 2026-12-10
	Para    string `json:"para"`
	Subject string `json:"subject"`
	Group   string `json:"group"`
	Topic   string `json:"topic"`
	Room    string `json:"room"`
	Status  string `json:"status"`  // as the site shows it, e.g. "Tasdiqlangan"
	Written bool   `json:"written"` // its report (bayonnoma) is written; the site offers "Yozish" until it is
}

const openLessonsPage = "/ochiq_dars_elon.asp"

func (c *Client) openLessons(ctx context.Context) ([]OpenLesson, error) {
	doc, err := c.page(ctx, openLessonsPage)
	if err != nil {
		return nil, err
	}
	list, ok := parseOpenLessons(doc)
	if !ok {
		return nil, errors.New("ochiq darslar jadvali topilmadi")
	}
	return list, nil
}

// parseOpenLessons reads the table whose header starts with Kodi and ends with Bayonnoma, by column name.
// ok is false when there is no such table; a teacher with no announcements gets an empty list.
func parseOpenLessons(doc *html.Node) (list []OpenLesson, ok bool) {
	for _, t := range tables(doc) {
		if len(t) == 0 {
			continue
		}
		col := map[string]int{}
		for i, h := range t[0] {
			col[h] = i
		}
		if _, k := col["Kodi"]; !k {
			continue
		}
		if _, k := col["Bayonnoma"]; !k {
			continue
		}
		ok = true
		list = []OpenLesson{}
		get := func(r []string, name string) string {
			if i, k := col[name]; k && i < len(r) {
				return r[i]
			}
			return ""
		}
		for _, r := range t[1:] {
			if len(r) < len(t[0]) || !isNumber(get(r, "Kodi")) {
				continue
			}
			report := get(r, "Bayonnoma")
			list = append(list, OpenLesson{Code: get(r, "Kodi"), Type: get(r, "Turi"), Date: get(r, "Sana"), Para: get(r, "Para"),
				Subject: get(r, "Fan"), Group: get(r, "Guruh"), Topic: get(r, "Mavzu"), Room: get(r, "Manzil"),
				Status:  strings.TrimSpace(strings.TrimLeft(get(r, "Holati"), "✓✔✗✘⏳ ")),
				Written: report != "" && !strings.Contains(report, "Yozish")})
		}
		return list, true
	}
	return nil, false
}
