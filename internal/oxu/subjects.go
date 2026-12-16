package oxu

import (
	"context"
	"errors"

	"golang.org/x/net/html"
)

// Subject is one of the teacher's subjects ("Pedagog fanlari") and how complete its materials are on the site.
type Subject struct {
	ID             string `json:"id"`
	Name           string `json:"name"`
	Dept           string `json:"dept"`
	Resources      string `json:"resources"`
	Plans          string `json:"plans"`     // study plans the subject is in ("Uquv reja soni")
	Programme      string `json:"programme"` // subject programmes (fan dasturi) on the site
	Syllabus       string `json:"syllabus"`
	Topics         string `json:"topics"`
	TopicResources string `json:"topic_resources"`
}

const subjectsPage = "/uqituvchi_fanlari.asp"

func (c *Client) subjects(ctx context.Context) ([]Subject, error) {
	doc, err := c.page(ctx, subjectsPage)
	if err != nil {
		return nil, err
	}
	list, ok := parseSubjects(doc)
	if !ok {
		return nil, errors.New("pedagog fanlari jadvali topilmadi")
	}
	return list, nil
}

// parseSubjects reads the table that has a Silabus column, by column name.
func parseSubjects(doc *html.Node) ([]Subject, bool) {
	for _, t := range tables(doc) {
		if len(t) == 0 {
			continue
		}
		col := map[string]int{}
		for i, h := range t[0] {
			col[h] = i
		}
		if _, k := col["Silabus"]; !k {
			continue
		}
		if _, k := col["Fan nomi"]; !k {
			continue
		}
		get := func(r []string, name string) string {
			if i, k := col[name]; k && i < len(r) {
				return r[i]
			}
			return ""
		}
		out := []Subject{}
		for _, r := range t[1:] {
			// the site repeats the headings as a row ("id", "Fan nomi", …): only a row with a numeric id is a subject
			if len(r) < len(t[0]) || get(r, "Fan nomi") == "" || !isNumber(get(r, "id")) {
				continue
			}
			out = append(out, Subject{ID: get(r, "id"), Name: get(r, "Fan nomi"), Dept: get(r, "Kafedra nomi"), Resources: get(r, "Resusrs soni"),
				Plans: get(r, "Uquv reja soni"), Programme: get(r, "Fan dastur"), Syllabus: get(r, "Silabus"), Topics: get(r, "Fan mavzulari"),
				TopicResources: get(r, "Mavzu resurslari")})
		}
		return out, true
	}
	return nil, false
}
