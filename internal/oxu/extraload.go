package oxu

import (
	"context"
	"errors"
	"strings"

	"golang.org/x/net/html"
)

// ExtraBand is one line of the additional load ("Qo'shimcha yuklamalarim"): a kind of work and how many
// hours it may bring.
type ExtraBand struct {
	Name     string `json:"name"`
	Limit    string `json:"limit"`    // "100 soatgacha", "1 hissa", "limitsiz"
	Approved string `json:"approved"` // "0 soat"
	Dept     string `json:"dept"`     // the "Kafedrada" column
}

// ExtraWork is one work the teacher entered against a band.
type ExtraWork struct {
	Work   string `json:"work"`
	Band   string `json:"band"`
	Date   string `json:"date"`
	Hours  string `json:"hours"`
	Status string `json:"status"`
}

// ExtraLoad is the year's additional load.
type ExtraLoad struct {
	Bands []ExtraBand `json:"bands"`
	Works []ExtraWork `json:"works"`
}

const extraLoadPage = "/yuklama/mening.asp"

func (c *Client) extraLoad(ctx context.Context) (*ExtraLoad, error) {
	doc, err := c.page(ctx, extraLoadPage)
	if err != nil {
		return nil, err
	}
	x, ok := parseExtraLoad(doc)
	if !ok {
		return nil, errors.New("qo'shimcha yuklama jadvali topilmadi")
	}
	return x, nil
}

// parseExtraLoad reads both tables by their column names; ok needs the bands table.
func parseExtraLoad(doc *html.Node) (*ExtraLoad, bool) {
	out := &ExtraLoad{Bands: []ExtraBand{}, Works: []ExtraWork{}}
	ok := false
	for _, t := range tables(doc) {
		if len(t) == 0 {
			continue
		}
		col := map[string]int{}
		for i, h := range t[0] {
			col[h] = i
		}
		get := func(r []string, name string) string {
			if i, k := col[name]; k && i < len(r) {
				return r[i]
			}
			return ""
		}
		_, limit := col["Limit"]
		_, approved := col["Tasdiqlangan"]
		_, work := col["Ish"]
		_, hours := col["Soat"]
		switch {
		case limit && approved:
			ok = true
			for _, r := range t[1:] {
				if name := get(r, "Band"); name != "" && len(r) >= len(t[0])-1 {
					out.Bands = append(out.Bands, ExtraBand{Name: name, Limit: get(r, "Limit"), Approved: get(r, "Tasdiqlangan"), Dept: get(r, "Kafedrada")})
				}
			}
		case work && hours:
			for _, r := range t[1:] {
				if w := get(r, "Ish"); w != "" && len(r) >= len(t[0])-1 {
					out.Works = append(out.Works, ExtraWork{Work: w, Band: get(r, "Band"), Date: get(r, "Sana"), Hours: get(r, "Soat"), Status: strings.TrimSpace(get(r, "Holati"))})
				}
			}
		}
	}
	return out, ok
}
