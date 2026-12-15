package server

// The day as the MCP connector reports it: the same timetable, attendance states and "Kutayotgan" list the
// Bugun page builds in web/app.js and web/lib/*.js, computed here because a connector has no browser.
// Constants that mirror the page's (the course, the para times, the stages of a work) are checked against
// the JS files by a test, so a change on one side fails until the other follows.

import (
	"math"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"attendance/internal/oxu"
	"attendance/internal/store"
)

// course mirrors COURSE in web/lib/rules.js: the owner's own group, taught Monday to Thursday at timetable
// paras 3 and 4 and stored as para 1 and 2 of the day.
var course = struct {
	Subject, Type, Group, Room string
	Days                       []time.Weekday
	SlotOf                     map[int64]int
}{
	Subject: "Algoritmlash", Type: "Amaliy", Group: "2-ATT-25", Room: "K4 / 309",
	Days:   []time.Weekday{time.Monday, time.Tuesday, time.Wednesday, time.Thursday},
	SlotOf: map[int64]int{1: 3, 2: 4},
}

// paraTimes mirrors PARA_TIMES in web/lib/dates.js.
var paraTimes = map[int][2]string{
	1: {"08:30", "09:50"}, 2: {"10:00", "11:20"}, 3: {"11:30", "12:50"}, 4: {"13:20", "14:40"}, 5: {"14:50", "16:10"},
	6: {"16:20", "17:40"}, 7: {"17:50", "19:10"}, 8: {"19:20", "20:40"}, 9: {"20:50", "22:10"},
}

var uzMonthsTitle = []string{"yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"}

const docFreshDays = 14 // DOC_FRESH_DAYS in web/app.js

func isoDay(t time.Time) string { return t.Format("2006-01-02") }

func parseDay(iso string) (time.Time, bool) {
	d, err := time.Parse("2006-01-02", iso)
	return d, err == nil && d.Format("2006-01-02") == iso
}

func shiftDay(iso string, n int) string {
	d, _ := time.Parse("2006-01-02", iso)
	return d.AddDate(0, 0, n).Format("2006-01-02")
}

func weekdayOf(iso string) time.Weekday {
	d, _ := time.Parse("2006-01-02", iso)
	return d.Weekday()
}

// semesterEnd is Pace.semester(...).end: the last day of the semester's weeks, never a Sunday.
func semesterEnd(sem store.Semester) string {
	if sem.Start == "" || sem.Weeks <= 0 {
		return ""
	}
	end := shiftDay(sem.Start, sem.Weeks*7-1)
	for weekdayOf(end) == time.Sunday {
		end = shiftDay(end, -1)
	}
	return end
}

var bracketName = regexp.MustCompile(`\(([^()]+)\)\s*$`)

// canonSubject is canonSubject in rules.js: "Name(Other name)" -> "Other name".
func canonSubject(name string) string {
	if m := bracketName.FindStringSubmatch(name); m != nil {
		return strings.TrimSpace(m[1])
	}
	return strings.TrimSpace(name)
}

var roomRe = regexp.MustCompile(`^(\d+)-o.quv bino,\s*([\d/]+)`)

func fmtRoom(r string) string {
	if m := roomRe.FindStringSubmatch(r); m != nil {
		return "K" + m[1] + " / " + m[2]
	}
	return r
}

var amaliyRe, maruzaRe = regexp.MustCompile(`(?i)amaliy`), regexp.MustCompile(`(?i)ma.ruza`)

func fmtType(t string) string {
	switch {
	case amaliyRe.MatchString(t):
		return "Amaliy"
	case maruzaRe.MatchString(t):
		return "Ma'ruza"
	}
	return t
}

func cancelKey(date string, para int, subject string) string {
	return date + "|" + strconv.Itoa(para) + "|" + canonSubject(subject)
}

func planKey(date string, para int, subject, group string) string {
	return date + "|" + strconv.Itoa(para) + "|" + subject + "|" + group
}

func atoi(s string) int { n, _ := strconv.Atoi(strings.TrimSpace(s)); return n }

// dayInputs is everything the day is computed from, read once per call.
type dayInputs struct {
	t, now    string // today and the clock, Tashkent: "2026-12-12", "11:40"
	data      *oxu.Data
	sessions  []store.Session
	cancelled map[string]bool
	plans     map[string]store.LessonPlan
	sem       store.Semester
	semEnd    string

	firstDay   string
	unsaved    map[string]oxu.Lesson // nil when the site's unsaved list was never read
	fetchedAt  float64
	siteLesson []oxu.Lesson
}

func newDayInputs(now time.Time, data *oxu.Data, sessions []store.Session, cancelled []store.CancelledLesson, plans []store.LessonPlan, sem store.Semester) *dayInputs {
	in := &dayInputs{t: isoDay(now), now: now.Format("15:04"), data: data, sessions: sessions, sem: sem, semEnd: semesterEnd(sem),
		cancelled: map[string]bool{}, plans: map[string]store.LessonPlan{}}
	for _, c := range cancelled {
		in.cancelled[cancelKey(c.Date, c.Para, c.Subject)] = true
	}
	for _, p := range plans {
		in.plans[planKey(p.Date, p.Para, p.Subject, p.Group)] = p
	}
	for _, s := range sessions {
		if in.firstDay == "" || s.Date < in.firstDay {
			in.firstDay = s.Date
		}
	}
	if data != nil {
		known := map[string]bool{}
		for _, l := range data.Lessons {
			known[l.Date+"|"+strconv.Itoa(atoi(l.Para))] = true
		}
		in.siteLesson = append(in.siteLesson, data.Lessons...)
		if data.Unsaved != nil {
			in.unsaved = map[string]oxu.Lesson{}
			for _, l := range data.Unsaved {
				k := l.Date + "|" + strconv.Itoa(atoi(l.Para))
				if !l.Independent() { // listed by the site, but it has no attendance to take
					in.unsaved[k] = l
				}
				if !known[k] {
					in.siteLesson = append(in.siteLesson, l)
				}
			}
		}
		in.fetchedAt = data.Fetched["unsaved"]
	}
	return in
}

// entry is one lesson of the timetable: the site's, or one of the course's generated ones.
type entry struct {
	date    string
	para    int // timetable para
	site    *oxu.Lesson
	session *store.Session
}

func (e entry) info() (subject, name, group, typ, room string) {
	if e.site != nil {
		return canonSubject(e.site.Subject), e.site.Subject, e.site.Group, fmtType(e.site.Type), fmtRoom(e.site.Room)
	}
	return course.Subject, course.Subject, course.Group, course.Type, course.Room
}

func (in *dayInputs) inSemester(date string) bool {
	return (in.sem.Start == "" || date >= in.sem.Start) && (in.semEnd == "" || date <= in.semEnd)
}

// entriesFor is Timetable.entriesFor: everything on the given days, cancelled lessons left out.
func (in *dayInputs) entriesFor(dates []string) []entry {
	var out []entry
	keep := func(e entry) {
		subject, _, _, _, _ := e.info()
		if !in.cancelled[cancelKey(e.date, e.para, subject)] {
			out = append(out, e)
		}
	}
	for _, date := range dates {
		for _, appPara := range []int64{1, 2} {
			var session *store.Session
			for i := range in.sessions {
				if s := &in.sessions[i]; s.Date == date && s.Para != nil && *s.Para == appPara {
					session = s
					break
				}
			}
			isDay := false
			for _, d := range course.Days {
				isDay = isDay || weekdayOf(date) == d
			}
			if session != nil || (isDay && in.inSemester(date) && (in.firstDay == "" || date >= in.firstDay)) {
				keep(entry{date: date, para: course.SlotOf[appPara], session: session})
			}
		}
		for i := range in.siteLesson {
			if l := &in.siteLesson[i]; l.Date == date {
				keep(entry{date: date, para: atoi(l.Para), site: l})
			}
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].date != out[j].date {
			return out[i].date < out[j].date
		}
		return out[i].para < out[j].para
	})
	return out
}

func (in *dayInputs) paraOver(date string, para int) bool {
	times, ok := paraTimes[para]
	return date < in.t || (date == in.t && ok && times[1] <= in.now)
}

func (in *dayInputs) running(date string, para int) bool {
	times, ok := paraTimes[para]
	return ok && date == in.t && times[0] <= in.now && in.now <= times[1]
}

// lessonEnd is when a lesson's para ends, unix seconds; Tashkent is UTC+5 all year.
func lessonEnd(date string, para int) float64 {
	d, _ := time.Parse("2006-01-02", date)
	times, ok := paraTimes[para]
	if !ok {
		return float64(d.AddDate(0, 0, 1).Add(-5 * time.Hour).Unix())
	}
	hh, mm := atoi(times[1][:2]), atoi(times[1][3:])
	return float64(d.Add(time.Duration(hh-5)*time.Hour + time.Duration(mm)*time.Minute).Unix())
}

// siteStatus is Timetable.siteStatus: independent, coming, missing, taken or unknown.
func (in *dayInputs) siteStatus(l *oxu.Lesson) string {
	if l.Independent() {
		return "independent"
	}
	para := atoi(l.Para)
	if !in.paraOver(l.Date, para) {
		return "coming"
	}
	if in.unsaved != nil {
		if _, ok := in.unsaved[l.Date+"|"+strconv.Itoa(para)]; ok {
			return "missing"
		}
	}
	if in.unsaved == nil || in.fetchedAt == 0 {
		return "unknown"
	}
	if in.fetchedAt >= lessonEnd(l.Date, para) {
		return "taken"
	}
	return "unknown"
}

func (in *dayInputs) planOf(e entry) *store.LessonPlan {
	subject, _, group, _, _ := e.info()
	if p, ok := in.plans[planKey(e.date, e.para, subject, group)]; ok {
		return &p
	}
	return nil
}

func planStage(p *store.LessonPlan) string {
	switch {
	case p == nil:
		return "none"
	case p.Ready:
		return "ready"
	case p.Topic != "" || len(p.Items) > 0:
		return "planned"
	}
	return "none"
}

// mcpLesson is one lesson as the connector reports it. No student is named: only counts.
type mcpLesson struct {
	Sana      string `json:"sana"`
	HaftaKuni string `json:"hafta_kuni"`
	Para      int    `json:"para"`
	Vaqt      string `json:"vaqt,omitempty"`
	Fan       string `json:"fan"`
	Guruh     string `json:"guruh,omitempty"`
	Turi      string `json:"turi,omitempty"`
	Xona      string `json:"xona,omitempty"`
	Manba     string `json:"manba"`   // "sayt" (digital.oxu.uz) or "ilova" (the course, recorded in this app)
	Davomat   string `json:"davomat"` // olingan, olinmagan, tugatilmagan, noma'lum, hozir, kutilmoqda; "mustaqil ta'lim": none is taken
	Keldi     *int64 `json:"keldi,omitempty"`
	Jami      *int64 `json:"jami,omitempty"`
	Reja      string `json:"reja"` // yo'q, bor, tayyor
	Mavzu     string `json:"mavzu,omitempty"`
	Natija    string `json:"natija,omitempty"` // o'tildi, qisman, keyingi darsga qoldi
}

var stageText = map[string]string{"none": "yo'q", "planned": "bor", "ready": "tayyor"}
var outcomeText = map[string]string{"done": "o'tildi", "partial": "qisman", "moved": "keyingi darsga qoldi"}

func (in *dayInputs) lesson(e entry) mcpLesson {
	_, name, group, typ, room := e.info()
	out := mcpLesson{Sana: e.date, HaftaKuni: uzWeekdays[weekdayOf(e.date)], Para: e.para, Fan: name, Guruh: group, Turi: typ, Xona: room, Manba: "ilova"}
	if t, ok := paraTimes[e.para]; ok {
		out.Vaqt = t[0] + "–" + t[1]
	}
	over := in.paraOver(e.date, e.para)
	switch {
	case e.site != nil:
		out.Manba = "sayt"
		out.Davomat = map[string]string{"independent": "mustaqil ta'lim", "coming": "kutilmoqda", "missing": "olinmagan", "taken": "olingan", "unknown": "noma'lum"}[in.siteStatus(e.site)]
	case e.session != nil && e.session.FinishedAt != nil:
		out.Davomat = "olingan"
		came, total := e.session.Came, e.session.Total
		out.Keldi, out.Jami = &came, &total
	case e.session != nil:
		out.Davomat = "tugatilmagan"
	case over:
		out.Davomat = "olinmagan"
	default:
		out.Davomat = "kutilmoqda"
	}
	if out.Davomat == "kutilmoqda" && in.running(e.date, e.para) {
		out.Davomat = "hozir"
	}
	p := in.planOf(e)
	out.Reja = stageText[planStage(p)]
	if p != nil {
		out.Mavzu, out.Natija = strings.TrimSpace(p.Topic), outcomeText[p.Outcome]
	}
	if out.Mavzu == "" && e.session != nil {
		out.Mavzu = strings.TrimSpace(e.session.Topic)
	}
	return out
}

func (in *dayInputs) lessons(dates []string) []mcpLesson {
	out := []mcpLesson{}
	for _, e := range in.entriesFor(dates) {
		out = append(out, in.lesson(e))
	}
	return out
}

func daysFrom(start string, n int) []string {
	out := make([]string, n)
	for i := range out {
		out[i] = shiftDay(start, i)
	}
	return out
}

// next is Timetable.nextEntry: the lesson happening now, or the next one whose attendance is not finished;
// an independent-study para is never it.
func (in *dayInputs) next() *mcpLesson {
	for _, e := range in.entriesFor(daysFrom(in.t, 14)) {
		times, ok := paraTimes[e.para]
		if (e.site == nil || !e.site.Independent()) && (e.date > in.t || (ok && times[1] >= in.now)) && !(e.session != nil && e.session.FinishedAt != nil) {
			l := in.lesson(e)
			return &l
		}
	}
	return nil
}

// clash is two different lessons on one para of one day (joint groups of one lesson are not a clash).
type mcpClash struct {
	Sana     string      `json:"sana"`
	Para     int         `json:"para"`
	Darslar  []mcpLesson `json:"darslar"`
	HaftaKun string      `json:"hafta_kuni"`
}

func (in *dayInputs) clashes(entries []entry) []mcpClash {
	byPara := map[string][]entry{}
	var order []string
	for _, e := range entries {
		k := e.date + "|" + strconv.Itoa(e.para)
		if _, ok := byPara[k]; !ok {
			order = append(order, k)
		}
		byPara[k] = append(byPara[k], e)
	}
	out := []mcpClash{}
	for _, k := range order {
		list := byPara[k]
		kinds := map[string]bool{}
		for _, e := range list {
			subject, _, _, typ, room := e.info()
			kinds[subject+"|"+typ+"|"+room] = true
		}
		if len(kinds) > 1 {
			c := mcpClash{Sana: list[0].date, Para: list[0].para, HaftaKun: uzWeekdays[weekdayOf(list[0].date)]}
			for _, e := range list {
				c.Darslar = append(c.Darslar, in.lesson(e))
			}
			out = append(out, c)
		}
	}
	return out
}

// ------------------------------------------------------------------ Kutayotgan

// mcpTask is one item of the Kutayotgan list, in the page's order: the urgent ones first.
type mcpTask struct {
	Daraja    string   `json:"daraja"` // shoshilinch or keyinroq
	Matn      string   `json:"matn"`
	Bolim     string   `json:"bolim,omitempty"`  // the app's page that handles it
	Havola    string   `json:"havola,omitempty"` // a digital.oxu.uz page, when the work is done there
	Tafsilot  []string `json:"tafsilot,omitempty"`
	urgentKey bool
}

// pendingInputs is what the list needs beyond the day itself.
type pendingInputs struct {
	syncState string
	unread    int
	debts     *store.Retakes
	students  []store.Student
	works     []store.KPIWork
	steps     map[string][]string
	marks     []store.KPIMark
	progress  []store.KPIProgress
}

const site = "https://digital.oxu.uz"

var (
	dgu         = regexp.MustCompile(`(?i)patent|dgu`)
	bookish     = regexp.MustCompile(`(?i)monografiya|darslik|qo.llanma`)
	articleish  = regexp.MustCompile(`(?i)maqola|tezis|anjuman`)
	gradedOther = regexp.MustCompile(`(?i)ma.suliyati|moddiy texnik|rektor ustamasi`) // GRADED_BY_OTHERS in rules.js
	tasdiq      = regexp.MustCompile(`(?i)tasdiq`)
	warning     = regexp.MustCompile(`(?i)ogohlantirish`)
	periodRe    = regexp.MustCompile(`(\d{4})[^\p{L}]+(\p{L}+)`)
)

const skippedStep = -1 // SKIPPED in rules.js

// workSteps is workSteps in rules.js: the stages a scientific work goes through before upload.
func workSteps(band string) []string {
	switch {
	case dgu.MatchString(band):
		return []string{"Hujjatlar tayyorlandi", "Topshirildi", "Guvohnoma olindi"}
	case bookish.MatchString(band):
		return []string{"Yozildi", "Taqrizdan o'tdi", "Chop etildi"}
	case articleish.MatchString(band):
		return []string{"Yozildi", "Topshirildi", "Qabul qilindi", "Chop etildi"}
	}
	return []string{"Boshlandi", "Tayyor"}
}

// periodKey is periodKey in dates.js: "2026 — Oktabr" -> "2026-10".
func periodKey(label string) string {
	m := periodRe.FindStringSubmatch(label)
	if m == nil {
		return ""
	}
	for i, name := range uzMonthsTitle {
		if strings.ToLower(m[2]) == name {
			return m[1] + "-" + strconv.Itoa(100 + i + 1)[1:]
		}
	}
	return ""
}

func num(s string) float64 {
	f, err := strconv.ParseFloat(strings.TrimSpace(strings.ReplaceAll(s, ",", ".")), 64)
	if err != nil || math.IsNaN(f) {
		return 0
	}
	return f
}

// bonusDueDay is DUE_DAY in web/lib/ustama.js: the month's bonus items are due by the 20th.
const bonusDueDay = 20

// bonusDue is the deadline as the app writes it: "20-dekabr".
func bonusDue(t string) string {
	d, _ := parseDay(t)
	return strconv.Itoa(bonusDueDay) + "-" + uzMonths[d.Month()-1]
}

// bonusOpen is ustamaOpen in web/lib/ustama.js: the month's items neither ticked nor graded, and the days
// left to the 20th (negative once the 20th has passed).
func (in *dayInputs) bonusOpen(p pendingInputs) (count, days int) {
	month := in.t[:7]
	var periods []oxu.KPIPeriod
	if in.data != nil {
		periods = in.data.Periods
	}
	var sitePeriod, template *oxu.KPIPeriod
	for i := range periods {
		if periodKey(periods[i].Label) == month {
			sitePeriod = &periods[i]
		}
	}
	template = sitePeriod
	if template == nil && len(periods) > 0 {
		template = &periods[len(periods)-1]
	}
	ticked, skipped := map[string]bool{}, map[string]bool{}
	for _, m := range p.marks {
		if m.Period == month && itemKind(m.Item) != "lms" { // the LMS item is the site's alone
			ticked[m.Item] = true
		}
	}
	for _, pr := range p.progress {
		if pr.Period == month && pr.Step == skippedStep && itemKind(pr.Item) != "mentor" { // mentor lessons can always be held
			skipped[pr.Item] = true
		}
	}
	// the open lesson is done once every stage is, each on its own: the teacher's ticks and what the site
	// shows (effectiveMarks in web/lib/ustama.js)
	for _, pr := range p.progress {
		if pr.Period == month && itemKind(pr.Item) == "open" && !skipped[pr.Item] && in.openLessonDone(pr, month) {
			ticked[pr.Item] = true
		}
	}
	// what the site settles: an article of this month or the last, the LMS approved for the semester
	if template != nil {
		var papers []oxu.Paper
		var lms *oxu.LMS
		if in.data != nil {
			if in.data.KPI != nil {
				papers = in.data.KPI.Papers
			}
			lms = in.data.LMS
		}
		covered, approved := articleCovers(papers, month), lmsApproved(lms, in.t)
		for _, i := range template.Items {
			if k := itemKind(i.Title); (k == "article" && covered) || (k == "lms" && approved) {
				ticked[i.Title] = true
			}
		}
	}
	if template != nil {
		for _, i := range template.Items {
			if num(i.Max) > 0 && !gradedOther.MatchString(i.Title) && !ticked[i.Title] && !skipped[i.Title] && !(sitePeriod != nil && i.Graded > 0) {
				count++
			}
		}
	}
	d, _ := parseDay(in.t)
	return count, bonusDueDay - d.Day()
}

// openSteps is RULE_STEPS.open in web/lib/rules.js: the owner's stages of the "Ochiq dars" item.
var openSteps = []string{"Dars o'tildi", "Kuzatuvchi o'qituvchi qatnashdi", "Videoga olindi", "Bayonnoma yozildi (qo'lda)",
	"Rahbarlar imzoladi", "Tizimga yuklandi", "Lavhalar izoh bilan Telegram guruhiga tashlandi"}

var (
	stageTeacherRe   = regexp.MustCompile(`(?i)telegram|instagram|guruhga`)
	stageReportRe    = regexp.MustCompile(`(?i)bayonnoma|imzo|tizimga|yuklan|yukla`)
	stageHeldRe      = regexp.MustCompile(`(?i)o.tildi|o.tkazildi|o.tdi`)
	stageAnnouncedRe = regexp.MustCompile(`(?i)rejalash|e.lon`)
	refusedRe        = regexp.MustCompile(`(?i)rad|bekor`)
)

// stageKind is stageKind in web/lib/openlessons.js: what the site can show of a stage; "" when only the
// teacher can know it.
func stageKind(name string) string {
	switch {
	case stageTeacherRe.MatchString(name):
		return ""
	case stageReportRe.MatchString(name):
		return "report"
	case stageHeldRe.MatchString(name):
		return "held"
	case stageAnnouncedRe.MatchString(name):
		return "announced"
	}
	return ""
}

// openLessonDone is openLessonStages in web/lib/openlessons.js, whole: every stage of the month's open
// lesson ticked by the teacher (each on its own) or shown by the site.
func (in *dayInputs) openLessonDone(pr store.KPIProgress, month string) bool {
	has := map[string]bool{}
	if in.data != nil {
		for _, o := range in.data.Open {
			if !strings.HasPrefix(o.Date, month) || refusedRe.MatchString(o.Status) {
				continue
			}
			has["announced"] = true
			if tasdiq.MatchString(o.Status) && in.paraOver(o.Date, atoi(o.Para)) {
				has["held"] = true
				if o.Written {
					has["report"] = true
				}
			}
		}
	}
	bits := pr.StageBits(len(openSteps))
	for n, name := range openSteps {
		if bits&(1<<n) == 0 && !has[stageKind(name)] {
			return false
		}
	}
	return true
}

var (
	fineRe     = regexp.MustCompile(`(?i)jarima|yuritilmasligi|o.tkazmaganlik`)
	foreignRe  = regexp.MustCompile(`(?i)xorijiy`)
	openRe     = regexp.MustCompile(`(?i)ochiq dars`)
	nbRe       = regexp.MustCompile(`(?i)\bNB\b|qayta o.zlashtir`)
	lmsRe      = regexp.MustCompile(`(?i)\bLMS\b`)
	articleRe  = regexp.MustCompile(`(?i)maqola`)
	mentorRe   = regexp.MustCompile(`(?i)shogird|shogirt`)
	localOAK   = regexp.MustCompile(`(?i)mahalliy\s+OAK\s+maqola`)
	termGroup  = regexp.MustCompile(`\b[A-Z]*\d*-[A-Z]+-(\d{2})\b`)
	termNumber = regexp.MustCompile(`(?i)(\d+)\s*-\s*semestr`)
)

// itemKind is itemKind in rules.js: the bonus items the owner has rules for.
func itemKind(title string) string {
	switch {
	case fineRe.MatchString(title):
		return ""
	case foreignRe.MatchString(title):
		return "foreign"
	case openRe.MatchString(title):
		return "open"
	case nbRe.MatchString(title):
		return "nb"
	case lmsRe.MatchString(title):
		return "lms"
	case articleRe.MatchString(title):
		return "article"
	case mentorRe.MatchString(title):
		return "mentor"
	}
	return ""
}

func nextMonth(key string) string {
	y, _ := strconv.Atoi(key[:4])
	m, _ := strconv.Atoi(key[5:7])
	if m == 12 {
		return strconv.Itoa(y+1) + "-01"
	}
	return strconv.Itoa(y) + "-" + strconv.Itoa(100 + m + 1)[1:]
}

// articleCovers is articleCover in ustama.js: a local OAK article uploaded this month or the month before.
func articleCovers(papers []oxu.Paper, month string) bool {
	for _, p := range papers {
		if localOAK.MatchString(p.Band) && len(p.Date) >= 7 && (p.Date[:7] == month || nextMonth(p.Date[:7]) == month) {
			return true
		}
	}
	return false
}

// currentTerm and termOf are the same in lms.js: autumn is September to January, named by its year.
func currentTerm(t string) string {
	y, _ := strconv.Atoi(t[:4])
	m, _ := strconv.Atoi(t[5:7])
	switch {
	case m >= 9:
		return strconv.Itoa(y) + "-kuz"
	case m == 1:
		return strconv.Itoa(y-1) + "-kuz"
	}
	return strconv.Itoa(y-1) + "-bahor"
}

func termOf(title string) string {
	g, n := termGroup.FindStringSubmatch(title), termNumber.FindStringSubmatch(title)
	if g == nil || n == nil {
		return ""
	}
	yy, _ := strconv.Atoi(g[1])
	sem, _ := strconv.Atoi(n[1])
	half := "-bahor"
	if sem%2 == 1 {
		half = "-kuz"
	}
	return strconv.Itoa(2000+yy+(sem-1)/2) + half
}

// lmsApproved is lmsBonus(...).state === "approved" in lms.js: every topic of this semester's modules made,
// with its video, and approved.
func lmsApproved(lms *oxu.LMS, t string) bool {
	if lms == nil {
		return false
	}
	now, any := currentTerm(t), false
	for _, m := range lms.Modules {
		if m.State == "del" {
			continue
		}
		if term := termOf(m.Title); term != "" && term != now {
			continue
		}
		plan, _ := strconv.Atoi(m.Plan)
		if plan <= 0 || len(m.TopicList) < plan {
			return false
		}
		for _, x := range m.TopicList {
			any = true
			if !x.Video || x.State != "approved" {
				return false
			}
		}
	}
	return any
}

func lessonLine(l mcpLesson) string {
	s := l.Sana + " (" + l.HaftaKuni + "), " + strconv.Itoa(l.Para) + "-para: " + l.Fan
	if l.Guruh != "" {
		s += ", " + l.Guruh
	}
	return s
}

func paraList(list []mcpLesson) string {
	var ps []string
	for _, l := range list {
		ps = append(ps, strconv.Itoa(l.Para))
	}
	return strings.Join(ps, ", ") + "-para"
}

func limit(lines []string, n int) []string {
	if len(lines) > n {
		return append(lines[:n:n], "… yana "+strconv.Itoa(len(lines)-n)+" ta")
	}
	return lines
}

// pending is the Kutayotgan list. Left out, unlike the page: the teaching-load pace and the LMS and
// subject-page tasks, whose rules live only in the page's JS.
func (in *dayInputs) pending(p pendingInputs) []mcpTask {
	var tasks []mcpTask
	add := func(urgent bool, text, page, link string, detail []string) {
		d := "keyinroq"
		if urgent {
			d = "shoshilinch"
		}
		tasks = append(tasks, mcpTask{Daraja: d, Matn: text, Bolim: page, Havola: link, Tafsilot: detail, urgentKey: urgent})
	}
	t := in.t
	tomorrow := shiftDay(t, 1)

	bonus, bonusDays := in.bonusOpen(p)
	due := bonusDue(in.t)
	if bonus > 0 && bonusDays >= 0 && bonusDays <= 3 {
		when := strconv.Itoa(bonusDays) + " kundan keyin"
		switch bonusDays {
		case 0:
			when = "bugun"
		case 1:
			when = "ertaga"
		}
		add(true, "Ustama muddati "+when+" ("+due+"): "+strconv.Itoa(bonus)+" ta band ochiq", "Ustama", "", nil)
	}
	syncText := map[string]string{"expired": "Sessiya tugadi, digital.oxu.uz ga qayta ulanish kerak", "wrong_account": "Saytda boshqa hisob ochiq",
		"error": "Sinxronlash xato berdi, Sozlamalarni tekshiring"}[p.syncState]
	if syncText != "" {
		add(true, syncText, "Sozlamalar", "", nil)
	}

	// clashes from now on, two weeks ahead, one item per weekday and para
	var ahead []entry
	for _, e := range in.entriesFor(daysFrom(t, 14)) {
		if !in.paraOver(e.date, e.para) {
			ahead = append(ahead, e)
		}
	}
	clashGroups := map[string][]mcpClash{}
	var clashOrder []string
	for _, c := range in.clashes(ahead) {
		k := c.HaftaKun + "|" + strconv.Itoa(c.Para)
		if _, ok := clashGroups[k]; !ok {
			clashOrder = append(clashOrder, k)
		}
		clashGroups[k] = append(clashGroups[k], c)
	}
	for _, k := range clashOrder {
		list := clashGroups[k]
		when := list[0].Sana + " (" + list[0].HaftaKun + ")"
		if len(list) > 1 {
			when = "har " + list[0].HaftaKun
		}
		var detail []string
		for _, c := range list {
			for _, l := range c.Darslar {
				detail = append(detail, lessonLine(l))
			}
		}
		add(true, "Ustma-ust: "+when+", "+strconv.Itoa(list[0].Para)+"-para", "Jadval", "", limit(detail, 10))
	}

	// missing attendance: the course's own lessons, then the site's unsaved ones
	var courseGaps []string
	if in.firstDay != "" {
		var dates []string
		for d := in.firstDay; d <= t; d = shiftDay(d, 1) {
			dates = append(dates, d)
		}
		es := in.entriesFor(dates)
		for i := len(es) - 1; i >= 0; i-- {
			e := es[i]
			if e.site == nil && in.paraOver(e.date, e.para) && !(e.session != nil && e.session.FinishedAt != nil) {
				courseGaps = append(courseGaps, lessonLine(in.lesson(e)))
			}
		}
	}
	var siteGaps []string
	if in.data != nil {
		start := ""
		if in.data.Load != nil {
			start = in.data.Load.Start
		}
		for _, l := range in.data.Unsaved {
			if !l.Independent() && l.Date >= start && in.paraOver(l.Date, atoi(l.Para)) && !in.cancelled[cancelKey(l.Date, atoi(l.Para), l.Subject)] {
				siteGaps = append(siteGaps, lessonLine(in.lesson(entry{date: l.Date, para: atoi(l.Para), site: &l})))
			}
		}
		sort.Sort(sort.Reverse(sort.StringSlice(siteGaps)))
	}
	if len(courseGaps)+len(siteGaps) > 0 {
		// the same words as the page: the total, then where the lessons are
		where := " (saytda)"
		switch {
		case len(courseGaps) > 0 && len(siteGaps) > 0:
			where = " (" + course.Group + ": " + strconv.Itoa(len(courseGaps)) + ", saytda: " + strconv.Itoa(len(siteGaps)) + ")"
		case len(courseGaps) > 0:
			where = " (" + course.Group + ")"
		}
		add(true, "Davomat olinmagan: "+strconv.Itoa(len(courseGaps)+len(siteGaps))+" ta dars"+where, "Jadval", "", limit(append(courseGaps, siteGaps...), 12))
	}

	// preparation: today's lessons still to come and tomorrow's
	var todayNone, tomorrowNone []mcpLesson
	notReady := 0
	for _, e := range in.entriesFor([]string{t, tomorrow}) {
		if in.paraOver(e.date, e.para) {
			continue
		}
		stage := planStage(in.planOf(e))
		switch {
		case stage == "none" && e.date == t:
			todayNone = append(todayNone, in.lesson(e))
		case stage == "none":
			tomorrowNone = append(tomorrowNone, in.lesson(e))
		case stage == "planned" && e.date == t:
			notReady++
		}
	}
	lines := func(list []mcpLesson) (out []string) {
		for _, l := range list {
			out = append(out, lessonLine(l))
		}
		return out
	}
	if len(todayNone) > 0 {
		add(true, "Bugun "+paraList(todayNone)+": reja yo'q", "Dars rejasi", "", lines(todayNone))
	}
	if p.unread > 0 {
		add(true, strconv.Itoa(p.unread)+" ta yangi bildirishnoma", "Bildirishnomalar", "", nil)
	}
	if bonus > 0 && bonusDays > 3 && bonusDays <= 7 {
		add(true, "Ustama: "+strconv.Itoa(bonus)+" ta band ochiq, "+due+"gacha "+strconv.Itoa(bonusDays)+" kun", "Ustama", "", nil)
	}
	if notReady > 0 {
		add(false, "Bugun "+strconv.Itoa(notReady)+" ta darsga hali tayyor emassiz", "Dars rejasi", "", nil)
	}
	if len(tomorrowNone) > 0 {
		add(false, "Ertangi "+paraList(tomorrowNone)+": reja yo'q", "Dars rejasi", "", lines(tomorrowNone))
	}
	if bonus > 0 && bonusDays > 7 {
		add(false, "Ustama: "+strconv.Itoa(bonus)+" ta band ochiq, "+due+"gacha "+strconv.Itoa(bonusDays)+" kun", "Ustama", "", nil)
	}
	if bonus > 0 && bonusDays < 0 {
		add(false, "Ustama: "+due+" muddati o'tdi, "+strconv.Itoa(bonus)+" ta band ochiq qoldi", "Ustama", "", nil)
	}
	if p.debts != nil {
		owed := 0
		for _, x := range p.debts.Items {
			if (in.sem.Start == "" || x.Date >= in.sem.Start) && x.RetakeAt == nil {
				owed++
			}
		}
		if owed > 0 {
			add(false, strconv.Itoa(owed)+" ta qarz topshirilmagan", "Qarzlar", "", nil)
		}
	}
	atRisk := 0
	for _, s := range p.students {
		if s.Active != 0 && s.Lessons >= 4 && float64(s.Missed)/float64(s.Lessons) >= .25 {
			atRisk++
		}
	}
	if atRisk > 0 {
		add(false, strconv.Itoa(atRisk)+" ta talaba darslarning 25% dan ko'pini qoldirgan", "Talabalar", "", nil)
	}
	if p.syncState == "none" {
		add(false, "Sinxronlash sozlanmagan: sayt ma'lumotlari yangilanmaydi", "Sozlamalar", "", nil)
	}
	ready := 0
	for _, w := range p.works {
		steps, ok := p.steps[w.Band]
		if !ok {
			steps = workSteps(w.Band)
		}
		if len(steps) > 0 && w.Step >= len(steps) {
			ready++
		}
	}
	if ready > 0 {
		add(false, strconv.Itoa(ready)+" ta ish saytga yuklashga tayyor", "Ilmiy KPI", "", nil)
	}
	if in.data != nil {
		if pl := in.data.Plan; pl != nil && !pl.Exists {
			text := "Shaxsiy ish rejasi yaratilmagan"
			if pl.Year != "" {
				text += " (" + pl.Year + " o'quv yili)"
			}
			add(false, text, "", site+"/shaxsiy_ish_reja/reja.asp", nil)
		}
		var due []string // this month's only: the report counts for this month's bonus, earlier months are settled
		for _, o := range in.data.Open {
			if !o.Written && strings.HasPrefix(o.Date, t[:7]) && tasdiq.MatchString(o.Status) && (o.Date < t || (o.Date == t && in.paraOver(o.Date, atoi(o.Para)))) {
				due = append(due, o.Date+", "+o.Para+"-para: "+o.Subject+", "+o.Group)
			}
		}
		if len(due) > 0 {
			add(true, "Ochiq dars bayonnomasi yozilmagan: "+strconv.Itoa(len(due))+" ta", "", site+"/ochiq_dars_elon.asp", limit(due, 10))
		}
		cut := shiftDay(t, -docFreshDays)
		for _, d := range in.data.Documents {
			if d.Date != "" && d.Date >= cut && d.Date <= t {
				add(warning.MatchString(d.Type), "Yangi hujjat: "+d.Type+" — "+d.Name+" ("+d.Date+")", "", site+"/hujjat.asp?id="+url.QueryEscape(d.ID), nil)
			}
		}
	}
	// the page's order: every urgent item first, each group in the order it was added
	sort.SliceStable(tasks, func(i, j int) bool { return tasks[i].urgentKey && !tasks[j].urgentKey })
	if tasks == nil {
		tasks = []mcpTask{}
	}
	return tasks
}
