// Package demo invents what a sync with digital.oxu.uz would bring, for `attendance demo --with-site`:
// a timetable, a teaching load, scientific KPI and the monthly bonus. Every name, number and group is
// made up; nothing here comes from the site.
package demo

import (
	"fmt"
	"time"

	"attendance/internal/oxu"
)

// Owner is the account the invented data belongs to.
const Owner = "100200"

var paraTime = map[int]string{1: "08:30 - 09:50", 2: "10:00 - 11:20", 3: "11:30 - 12:50", 4: "13:20 - 14:40", 5: "14:50 - 16:10",
	6: "16:20 - 17:40", 7: "17:50 - 19:10", 8: "19:20 - 20:40", 9: "20:50 - 22:10"}

// a class taught every week on one weekday, from its first to its last day
type class struct {
	subject, typ, group, room string
	weekday                   time.Weekday
	para                      int
	from, to                  string // "" means the semester's own bounds
}

// Snapshot is the invented sync result for a semester starting on start, read on the day today
// (Tashkent): the schedule up to two weeks ahead, and two lessons of the past week left unsaved.
func Snapshot(start, today time.Time) *oxu.Data {
	day := func(t time.Time) string { return t.Format("2006-01-02") }
	semEnd := start.AddDate(0, 0, 15*7-1)
	// a part-time group's session: three weeks around today
	sesFrom, sesTo := today.AddDate(0, 0, -9), today.AddDate(0, 0, 11)
	classes := []class{
		{"Ma`lumotlar tuzilmasi va algoritmlar", "Ma`ruza", "K4-ATT-25", "4-o'quv bino, 306-informatika xonasi", time.Tuesday, 6, "", ""},
		{"Ma`lumotlar tuzilmasi va algoritmlar", "Amaliy", "K4-ATT-25", "4-o'quv bino, 306-informatika xonasi", time.Friday, 5, "", ""},
		{"Tibbiyotda axborot texnologiyalar", "Amaliy", "14-OHI-26", "7-o'quv bino, 202-kompyuter xonasi", time.Wednesday, 7, "", ""},
		{"Tibbiyotda axborot texnologiyalar", "Amaliy", "23-OHI-26_yopildi_24.09.2026", "7-o'quv bino, 202-kompyuter xonasi", time.Thursday, 7, day(start), day(start.AddDate(0, 0, 10))},
		{"Bulutli texnologiyalar va taqsimlangan tizimlar", "Ma`ruza", "S1-KT-22, S3-KT-22", "4-o'quv bino, 404-ma`ruzalar xonasi", time.Monday, 6, day(sesFrom), day(sesTo)},
		{"Bulutli texnologiyalar va taqsimlangan tizimlar", "Ma`ruza", "S1-KT-22, S3-KT-22", "4-o'quv bino, 404-ma`ruzalar xonasi", time.Thursday, 6, day(sesFrom), day(sesTo)},
		{"Bulutli texnologiyalar va taqsimlangan tizimlar", "Amaliy", "S1-KT-22", "4-o'quv bino, 308-kompyuter xonasi", time.Saturday, 4, day(sesFrom), day(sesTo)},
		{"Bulutli texnologiyalar va taqsimlangan tizimlar", "Amaliy", "S3-KT-22", "4-o'quv bino, 308-kompyuter xonasi", time.Wednesday, 5, day(sesFrom), day(sesTo)},
		// an independent-study para, as the site has it: no attendance, but listed as unsaved once it is over
		{"Ma`lumotlar tuzilmasi va algoritmlar", "Mustaqil talim", "K4-ATT-25", "4-o'quv bino, 404-ma`ruzalar xonasi", time.Monday, 7, "", ""},
		// on the course's own para: a timetable clash, as the real one on Mondays
		{"Bulutli texnologiyalar va taqsimlangan tizimlar", "Amaliy", "S1-KT-22", "4-o'quv bino, 308-kompyuter xonasi", time.Monday, 4, day(sesFrom), day(sesTo)},
	}
	// the site publishes the schedule only two weeks ahead
	last := today.AddDate(0, 0, 14)
	if semEnd.Before(last) {
		last = semEnd
	}
	var lessons []oxu.Lesson
	id := 168000
	for d := start; !d.After(last); d = d.AddDate(0, 0, 1) {
		for _, c := range classes {
			if d.Weekday() != c.weekday || (c.from != "" && day(d) < c.from) || (c.to != "" && day(d) > c.to) {
				continue
			}
			id++
			lessons = append(lessons, oxu.Lesson{Date: day(d), Para: fmt.Sprint(c.para), Time: paraTime[c.para], Subject: c.subject,
				Type: c.typ, Group: c.group, Room: c.room, URL: fmt.Sprintf("/davomat_uqituvchi.asp?dars=%d", id)})
		}
	}
	// lessons whose attendance was not saved on the site, and the independent-study paras, which the site
	// lists too though they have none
	unsaved := []oxu.Lesson{}
	missing := 0
	for i := len(lessons) - 1; i >= 0; i-- {
		l := lessons[i]
		// the independent-study paras of the last week, and two lessons from two to eight days ago: never
		// yesterday's, so the week on screen always has a site lesson whose attendance is taken
		recent := l.Date >= day(today.AddDate(0, 0, -1))
		if l.Date < day(today) && l.Date >= day(today.AddDate(0, 0, -8)) && (l.Independent() || (missing < 2 && !recent)) {
			unsaved = append(unsaved, l)
			if !l.Independent() {
				missing++
			}
		}
	}
	load := &oxu.Load{Semester: fmt.Sprintf("%d-%d Kuzgi semestr", start.Year(), start.Year()+1), Start: day(start.AddDate(0, 0, -30)),
		Position: "o'qituvchi", Total: "530", Lectures: "92", Items: []oxu.LoadItem{
			{Group: "K4-ATT-25", Subject: "Ma`lumotlar tuzilmasi va algoritmlar", Type: "Ma`ruza", Hours: "30", Students: "24", Total: "30"},
			{Group: "K4-ATT-25", Subject: "Ma`lumotlar tuzilmasi va algoritmlar", Type: "Amaliy", Hours: "30", Students: "24", Total: "30"},
			{Group: "K4-ATT-25", Subject: "Ma`lumotlar tuzilmasi va algoritmlar", Type: "Mustaqil talim", Hours: "60", Students: "24", Total: "60"},
			{Group: "14-OHI-26", Subject: "Tibbiyotda axborot texnologiyalar", Type: "Amaliy", Hours: "30", Students: "18", Total: "30"},
			{Group: "23-OHI-26_yopildi_24.09.2026", Subject: "Tibbiyotda axborot texnologiyalar", Type: "Amaliy", Hours: "16", Students: "15", Total: "16"},
			{Group: "S1-KT-22, S3-KT-22", Subject: "Bulutli texnologiyalar va taqsimlangan tizimlar", Type: "Ma`ruza", Hours: "16", Students: "40", Total: "16"},
			{Group: "S1-KT-22", Subject: "Bulutli texnologiyalar va taqsimlangan tizimlar", Type: "Amaliy", Hours: "8", Students: "20", Total: "8"},
			{Group: "S3-KT-22", Subject: "Bulutli texnologiyalar va taqsimlangan tizimlar", Type: "Amaliy", Hours: "8", Students: "20", Total: "8"},
		}}
	kpi := &oxu.KPI{
		K: "6.00", Category: "C", Threshold: "17.00", Rank: "37", Of: "773",
		Bands: []oxu.KPIBand{
			{Name: "Scopus maqola (20 x kvartil koeff / mualliflar)", Str: "B", Weight: "20", Count: "0", Score: "0.00", Limit: "—"},
			{Name: "OAK ro'yxatidagi jurnalda maqola", Str: "A", Weight: "4", Count: "1", Score: "4.00", Limit: "8", Min: "1"},
			{Name: "Xalqaro anjumanda tezis", Str: "A", Weight: "1", Count: "2", Score: "2.00", Limit: "3"},
			{Name: "O'quv qo'llanma kafedra hisobiga", Str: "D", Weight: "4", Count: "0", Score: "0.00", Limit: "4"},
			{Name: "DGU guvohnomasi", Str: "A", Weight: "2", Count: "0", Score: "0.00", Limit: "2"},
			{Name: "Patent (IAP, FAP, SAP) kafedra hisobiga", Str: "C", Weight: "2", Count: "0", Score: "0.00", Limit: "2"},
			{Name: "Xo'jalik shartnomasi (1 mln so'm = 1 ball)", Str: "A", Weight: "1", Count: "0", Score: "0.00", Limit: "10"},
		},
		Papers: []oxu.Paper{
			{Title: "Talabalar davomatini raqamli kuzatish usullari", Band: "OAK ro'yxatidagi jurnalda maqola", Date: day(start.AddDate(0, 0, 20)), Status: "Tasdiqlangan"},
			{Title: "Bulutli hisoblash ta'limda", Band: "Xalqaro anjumanda tezis", Date: day(start.AddDate(0, 0, 35)), Status: "Ko'rib chiqilmoqda"},
			{Title: "Algoritmlash fanidan o'quv qo'llanma", Band: "O'quv qo'llanma", Date: day(start.AddDate(0, 0, 40)), Status: "Yuklandi"},
			{Title: "Davomat hisobi dasturi", Band: "DGU guvohnomasi", Date: day(start.AddDate(0, 0, 42)), Status: "Rad etildi"},
		},
	}
	item := func(title, max, min string, value string, graded int, criteria ...string) oxu.KPIItem {
		if criteria == nil {
			criteria = []string{}
		}
		return oxu.KPIItem{Title: title, Value: value, Max: max, Min: min, Graded: graded, Criteria: criteria}
	}
	months := []string{"Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"}
	prev := today.AddDate(0, -1, 0)
	label := func(t time.Time) string { return fmt.Sprintf("%d — %s", t.Year(), months[t.Month()-1]) }
	periods := []oxu.KPIPeriod{
		{Label: label(prev), Score: "35", Items: []oxu.KPIItem{
			item("Ochiq dars o'tkazish", "5", "0", "5", 1, "Ochiq dars rejasi tasdiqlangan", "Kafedra bayonnomasi"),
			item("Ilmiy maqola tayyorlash", "5", "0", "0", 0),
			item("LMS uchun video kontent", "5", "0", "5", 1),
			item("Professor o'qituvchining dars jarayonidagi mas'uliyati", "10", "0", "10", 1),
			item("Rektor ustamasi", "15", "0", "15", 1),
			item("Darsga kechikish", "0", "-5", "0", 0),
		}},
		{Label: label(today), Items: []oxu.KPIItem{
			item("Ochiq dars o'tkazish", "5", "0", "", 0, "Ochiq dars rejasi tasdiqlangan", "Kafedra bayonnomasi"),
			item("Ilmiy maqola tayyorlash", "5", "0", "", 0),
			item("LMS uchun video kontent", "5", "0", "", 0),
			item("Metodik ishlanma", "5", "0", "", 0),
			item("Professor o'qituvchining dars jarayonidagi mas'uliyati", "10", "0", "", 0),
			item("Rektor ustamasi", "15", "0", "", 0),
			item("Darsga kechikish", "0", "-5", "", 0),
		}},
	}
	topic := func(n, title, state string, res int, video bool) oxu.LMSTopic {
		return oxu.LMSTopic{N: n, Title: title, State: state, Resources: res, Video: video, Ready: video}
	}
	lms := &oxu.LMS{Pending: "2", Unread: "0", Requests: "0", Progress: "64%", Modules: []oxu.LMSModule{
		{ID: "101", Title: "Kiberxavfsizlik asoslari (S1-ATT-24) (5-semestr)", Subject: "Kiberxavfsizlik asoslari · Aniq fanlar va raqamli texnologiyalar kafedrasi",
			Status: "Faol", State: "faol", Open: "4", Topics: "6", Credits: "6", Hours: "180", Students: "24", Plan: "8",
			TopicList: []oxu.LMSTopic{
				topic("1", "1-mavzu. Kiberxavfsizlikning asosiy tushunchalari", "approved", 5, true),
				topic("2", "2-mavzu. Axborotning kriptografik himoyasi", "approved", 5, true),
				topic("3", "3-mavzu. Foydalanishni nazoratlash", "approved", 4, false),
				topic("4", "4-mavzu. Tarmoq xavfsizligi asoslari", "approved", 4, false),
				topic("5", "5-mavzu. Dasturiy vositalar xavfsizligi", "returned", 3, false),
				topic("6", "6-mavzu. Axborot xavfsizligi siyosati", "review", 3, false),
			}},
		{ID: "102", Title: "Kiberxavfsizlik asoslari (kechki) K1-ATT-25 4-semestr", Subject: "Kiberxavfsizlik asoslari · Aniq fanlar va raqamli texnologiyalar kafedrasi",
			Status: "Qoralama", State: "draft", Open: "0", Topics: "1", Credits: "6", Hours: "180", Students: "0",
			Notes: []string{"1 qoralama"}, Warning: "mavzular soni belgilanmagan",
			TopicList: []oxu.LMSTopic{topic("1", "1-mavzu. Kirish", "draft", 0, false)}},
	}}
	return &oxu.Data{Account: Owner, Lessons: lessons, Unsaved: unsaved, Load: load, KPI: kpi, Periods: periods, LMS: lms,
		Open: []oxu.OpenLesson{
			{Code: "1001", Type: "Ochiq dars", Date: today.AddDate(0, 0, -9).Format("2006-01-02"), Para: "3", Subject: "Algoritmlash", Group: "2-ATT-25", Topic: "Saralash", Room: "K4 / 309", Status: "Tasdiqlangan"},
			{Code: "1002", Type: "Ochiq dars", Date: today.AddDate(0, 0, 3).Format("2006-01-02"), Para: "4", Subject: "Algoritmlash", Group: "2-ATT-25", Topic: "Qidiruv", Room: "K4 / 309", Status: "Tasdiqlangan"},
		},
		Extra: &oxu.ExtraLoad{Works: []oxu.ExtraWork{}, Bands: []oxu.ExtraBand{
			{Name: "Ilmiy maqolalar, tezislar va konferensiya materiallarini tayyorlash", Limit: "100 soatgacha", Approved: "0 soat"},
			{Name: "LMS elektron kontenti, videodarslar va raqamli resurslar", Limit: "100 soatgacha", Approved: "0 soat"},
			{Name: "O'quv qo'llanma tayyorlash va nashr ettirish", Limit: "50 soatgacha", Approved: "0 soat"},
			{Name: "Scopus bazasidagi ilmiy maqolalarga iqtiboslar sonini oshirish", Limit: "limitsiz", Approved: "0 soat"},
		}},
		Subjects: []oxu.Subject{
			{ID: "121", Name: "Bulutli texnologiyalar va taqsimlangan tizimlar", Resources: "8", Plans: "1", Programme: "0", Syllabus: "0", Topics: "16", TopicResources: "0"},
			{ID: "448", Name: "Ma'lumotlar tuzilmasi va algoritmlar", Resources: "8", Plans: "1", Programme: "1", Syllabus: "0", Topics: "24", TopicResources: "0"},
			// the site's heading row, as data saved by an older version has it: no page may show it
			{ID: "id", Name: "Fan nomi", Dept: "Kafedra nomi", Programme: "Fan dastur", Syllabus: "Silabus", Topics: "Fan mavzulari"},
		},
		Topics: []oxu.SubjectTopics{{Subject: "Bulutli texnologiyalar va taqsimlangan tizimlar", Plan: "60610100 - Kompyuter ilmlari", Topics: []oxu.SiteTopic{
			{N: "1", Title: "Infratuzilma xizmat sifatida - IaaS", Type: "Ma'ruza", Resource: true},
			{N: "2", Title: "Platforma xizmat sifatida - PaaS", Type: "Ma'ruza", Resource: true},
			{N: "3", Title: "Bulutdagi obyektlar va ma'lumotlarni tekshirish", Type: "Amaliyot"},
		}}},
		Documents: []oxu.Document{
			{ID: "1", Type: "Ogohlantirish", Name: "Davomat kiritilmagani haqida ogohlantirish", Date: day(today.AddDate(0, 0, -3))},
			{ID: "2", Type: "Buyruq", Name: "Ochiq darslar jadvali to'g'risida buyruq", Date: day(today.AddDate(0, -2, 0))},
		},
		Plan: &oxu.WorkPlan{Year: "2026-2027", Heading: "Bu o'quv yili uchun reja hali yaratilmagan"},
		Months: []oxu.Month{
			{Month: months[prev.Month()-1], Result: "35", Percent: "35%", Status: "Hisoblangan"},
			{Month: months[prev.AddDate(0, -1, 0).Month()-1], Result: "20", Percent: "20%", Status: "Hisoblangan"},
			// six months, as the site shows after a semester: the history must still fit a phone
			{Month: months[prev.AddDate(0, -2, 0).Month()-1], Result: "40", Percent: "40%", Status: "Hisoblangan"},
			{Month: months[prev.AddDate(0, -3, 0).Month()-1], Result: "55", Percent: "55%", Status: "Hisoblangan"},
			{Month: months[prev.AddDate(0, -4, 0).Month()-1], Result: "30", Percent: "30%", Status: "Hisoblangan"},
			{Month: months[prev.AddDate(0, -5, 0).Month()-1], Result: "45", Percent: "45%", Status: "Hisoblangan"},
		}}
}
