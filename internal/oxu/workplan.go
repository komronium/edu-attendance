package oxu

import (
	"context"
	"errors"
	"regexp"
	"strings"

	"golang.org/x/net/html"
)

// WorkPlan is the teacher's personal work plan for the academic year ("Shaxsiy ish rejam"). Only whether it
// exists is read for now: the page of a created plan has not been seen yet.
type WorkPlan struct {
	Year    string `json:"year"` // "2026-2027"
	Exists  bool   `json:"exists"`
	Heading string `json:"heading"` // the page's own words about the plan
}

const workPlanPage = "/shaxsiy_ish_reja/reja.asp"

var studyYearRe = regexp.MustCompile(`(\d{4}-\d{4}) o'quv yili`)

func (c *Client) workPlan(ctx context.Context) (*WorkPlan, error) {
	doc, err := c.page(ctx, workPlanPage)
	if err != nil {
		return nil, err
	}
	p, ok := parseWorkPlan(doc)
	if !ok {
		return nil, errors.New("shaxsiy ish rejasi sahifasi tanilmadi")
	}
	return p, nil
}

// parseWorkPlan needs the page's own title, so a changed page is a warning rather than "no plan".
func parseWorkPlan(doc *html.Node) (*WorkPlan, bool) {
	var title *html.Node
	walk(doc, func(n *html.Node) {
		if title == nil && n.Type == html.ElementNode && n.Data == "h1" && strings.Contains(text(n), "Shaxsiy ish rejam") {
			title = n
		}
	})
	if title == nil {
		return nil, false
	}
	// the plan's block: the nearest ancestor of the title that also holds the plan's state
	box := title.Parent
	for box.Parent != nil && len(byTag(box, "h2")) == 0 {
		box = box.Parent
	}
	all := strings.ReplaceAll(text(box), "‘", "'")
	p := &WorkPlan{Exists: !strings.Contains(all, "hali yaratilmagan")}
	if g := studyYearRe.FindStringSubmatch(all); g != nil {
		p.Year = g[1]
	}
	if h2 := byTag(box, "h2"); len(h2) > 0 {
		p.Heading = text(h2[0])
	}
	return p, true
}

func byTag(root *html.Node, tag string) []*html.Node {
	var out []*html.Node
	walk(root, func(n *html.Node) {
		if n.Type == html.ElementNode && n.Data == tag {
			out = append(out, n)
		}
	})
	return out
}
