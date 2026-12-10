package oxu

import (
	"context"
	"errors"
	"net/url"
	"strings"

	"golang.org/x/net/html"
)

// SiteTopic is one topic of a subject as the site lists it ("O'qituvchi fan mavzulari").
type SiteTopic struct {
	N        string `json:"n"`
	Title    string `json:"title"`
	Type     string `json:"type"`     // Ma'ruza, Amaliyot, ...
	Resource bool   `json:"resource"` // a resource is attached
}

// SubjectTopics is one subject's topics in one study plan, this semester.
type SubjectTopics struct {
	Subject string      `json:"subject"`
	Plan    string      `json:"plan"` // the study plan (o'quv reja) line, e.g. "60610100 - Kompyuter ilmlari ..."
	Topics  []SiteTopic `json:"topics"`
}

const topicsPage = "/uqituvchi_fan_mavzulari.asp"

// subjectTopics reads, for every subject the page offers, its topics this semester in each study plan.
// The page remembers its last filter on the site's side, so every query names all four of them:
// "dars_turi=0" is "every kind of lesson".
func (c *Client) subjectTopics(ctx context.Context) ([]SubjectTopics, error) {
	base, err := c.page(ctx, topicsPage)
	if err != nil {
		return nil, err
	}
	want := currentSemester(c.now())
	ses := ""
	for _, o := range selectOptions(base, "ses") {
		if strings.HasPrefix(o.text, want) {
			ses = o.value
		}
	}
	if ses == "" {
		return nil, errors.New("fan mavzulari: joriy semestr topilmadi")
	}
	out := []SubjectTopics{}
	for _, f := range selectOptions(base, "fan") {
		if !isNumber(f.value) || f.value == "0" {
			continue
		}
		withFan, err := c.page(ctx, topicsPage+"?"+url.Values{"fan": {f.value}}.Encode())
		if err != nil {
			return nil, err
		}
		for _, u := range selectOptions(withFan, "ur_fan") {
			if !isNumber(u.value) || u.value == "0" {
				continue
			}
			q := url.Values{"ses": {ses}, "fan": {f.value}, "ur_fan": {u.value}, "dars_turi": {"0"}}
			doc, err := c.page(ctx, topicsPage+"?"+q.Encode())
			if err != nil {
				return nil, err
			}
			out = append(out, SubjectTopics{Subject: f.text, Plan: u.text, Topics: parseSiteTopics(doc)})
		}
	}
	return out, nil
}

// parseSiteTopics reads the table with a "Mavzu nomi" column, by column name.
func parseSiteTopics(doc *html.Node) []SiteTopic {
	out := []SiteTopic{}
	for _, t := range tables(doc) {
		if len(t) == 0 {
			continue
		}
		col := map[string]int{}
		for i, h := range t[0] {
			col[h] = i
		}
		ti, ok := col["Mavzu nomi"]
		if !ok {
			continue
		}
		get := func(r []string, name string) string {
			if i, k := col[name]; k && i < len(r) {
				return r[i]
			}
			return ""
		}
		for _, r := range t[1:] {
			if len(r) <= ti || r[ti] == "" {
				continue
			}
			res := get(r, "Resurs")
			out = append(out, SiteTopic{N: get(r, "N"), Title: r[ti], Type: get(r, "Dars turi"), Resource: firstNumber.MatchString(res)})
		}
	}
	return out
}
