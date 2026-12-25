# osman1159ss-bot.github.io

**[Forty out of Forty](https://osman1159ss-bot.github.io/)** is a training site for the Junior Balkan Mathematical Olympiad: a 16-week plan, 1,155 problems, mock exams and interactive labs. It works offline; see [README.txt](README.txt).

**[Tools](https://osman1159ss-bot.github.io/tools/)** fix common problems with Arabic text, math and websites. Each one is a web page plus a single JavaScript file with no dependencies, which also runs on the command line with Node.

| Tool | What it fixes | Command line |
|---|---|---|
| [rtl](https://osman1159ss-bot.github.io/rtl/) | Arabic mixed with English or code shows in the wrong order | `node rtl/bidi.js isolate comment.md` |
| [pdf](https://osman1159ss-bot.github.io/pdf/) | Arabic copied from a PDF comes out reversed | `node pdf/pdftext.js copied.txt` |
| [csv](https://osman1159ss-bot.github.io/csv/) | Arabic shows as `Ø§Ù„` in Excel | `node csv/encoding.js data.csv > fixed.csv` |
| [subs](https://osman1159ss-bot.github.io/subs/) | Subtitle punctuation lands on the wrong side | `node subs/subs.js movie.srt > fixed.srt` |
| [math](https://osman1159ss-bot.github.io/math/) | `\( x \)` from AI chats doesn't render | `node math/mathfix.js github answer.md` |
| [search](https://osman1159ss-bot.github.io/search/) | Search misses أحمد when you type احمد | `node search/arsearch.js "احمد" file.txt` |
| [doctor](https://osman1159ss-bot.github.io/doctor/) | A GitHub Pages site is blank or unstyled | `node doctor/doctor.js my-site` |

Run all the tests with `node --test */*.test.js`.
