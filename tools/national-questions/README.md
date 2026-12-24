# National test questions

"Compare with public school" (`apps/app/src/engine/compare.ts`) asks real questions from the National Assessment of Educational Progress (NAEP) and shows how public school students did on them. They come from the [NAEP Questions Tool](https://www.nationsreportcard.gov/nqt/), run by the National Center for Education Statistics, part of the US Department of Education.

In an empty folder:

1. `python3 <repo>/tools/national-questions/list.py` lists the released questions.
2. `python3 <repo>/tools/national-questions/collect.py` fetches each one with the results for national public schools ("National public"). It takes about an hour.
3. `python3 <repo>/tools/national-questions/build.py .` writes `packages/content/national/questions.json` and `apps/app/public/national/`.

What is left out, and why:

- Reading. Its passages belong to their authors.
- Photographs, stock pictures and quoted passages, which belong to others. Each picture used was looked at by hand; the lists are in `build.py`.
- Questions tied to an atlas, and ones that have gone out of date.
- Written answers, because nobody here can score them the way the test does.

The page names NCES as the source and says that the Department doesn't endorse Playhouse. The students answered in a timed classroom sitting, so the page says to read the comparison as a rough guide.
