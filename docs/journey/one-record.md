# One school record from age three to Grade 8

I imagined being a parent with one book, a toy, no printer and no US coins. My child has just turned three. We often speak another language at home. Some weeks we have Wednesday off. I wanted to know what I could count as an answer, what to try when my child guessed, and whether the planner would ask us to review something we hadn't learned.

I followed the daily lists by computer and worked through selected questions as parent and child. The dialogue below is invented. I didn't teach a real child, read every lesson in full or try every activity.

## A moment from each year

| Level | What the child tries | What the parent can do |
| --- | --- | --- |
| Pre-K 3 | Turns the upside-down book around without saying anything. | Accept the gesture. Let the child turn a page for the toy. With one book, close it and change its position. |
| Pre-K 4 | Guesses “hat” from the picture before hearing the whole word. | Turn the cards over. Slide the first sound into the rest of the word, then let the child find the picture. Save the second day of a unit check for another day. |
| Kindergarten | Pulls the towel to bring a toy closer but doesn't know “near” or “far” in English. | Point to the two ends together. Ask which way the toy moved. The first science game can start before the first reading lesson is finished. |
| Grade 1 | Counts ten steps up from 46. | Make four bundles of ten and six loose ones. Add a bundle, then take it away and remove one more. Ask what stayed the same in 56, 46 and 36. |
| Grade 2 | “There aren't any tens in 503. How can I take ten away?” | Trade one hundred for ten tens. Remove one ten. Read the four hundreds, nine tens and three ones. Two digits changed. |
| Grade 3 | Rounds 573 and 249 to get 800, then worries that 822 is wrong. | Ask which number was rounded up and which was rounded down. One gained 27 and the other lost 49, so the estimate came out 22 low. |
| Grade 4 | “Which label do I put on someone who was captured?” | Leave that card aside. Ask who decided. Make a fourth label for people taken by force. |
| Grade 5 | Shares three pizzas among four people and writes 4/3. | Cut each paper pizza into quarters. Each person gets three quarters. Would there have been enough for everyone to get more than a whole pizza? |
| Grade 6 | Calls the distance from −3 to 5 two units. | Trace the route through zero. Three steps and five steps make eight. The other side is six, so a walk around the rectangle takes 28 units. |
| Grade 7 | Divides the loss of 3 by the new value of 22. | Draw the original 25 boxes and cross out three. Split each box into four. Twelve of the original hundred parts are gone. This history lesson arrives before the math lesson on percent change. |
| Grade 8 | Writes 9h + 6 for a bike rental with a $9 fixed fee and $6 per hour. | Try zero hours and two hours. The fee stays at $9 and two hours cost another $12. Ask which part of 6h + 9 grows. |

## What the planner did

I started each level on a Monday in January, kept the previous years' entries, and ticked every scheduled block for 180 weekdays. Across 1,980 school days the record held 15,974 entries, including daily habits. All 1,524 required lessons finished. The other 18 lessons are optional. A family that needs more time can take it. The run assumes every planned task was done.

The [daily plan test](../../packages/content/tests/year.test.ts) checks prerequisite order, separate sittings and completion within each level. The [weekly math test](../../packages/content/tests/weekly-parts.test.ts) follows both a five-day week and a week without Wednesday. For every review problem it checks that the source lesson has finished by that point in the list.

The longest Grade 8 list still totals six hours, including movement and reading. English day four of the year-end check alone takes about 150 minutes. The [guide](../../content/g8/readiness-check.md) allows the second sitting after a long break or the following morning. Save the writing for then if needed.

## Trying different calendars

After `bun run build`, run `bun tools/check-years.ts`. It follows the same child through all eleven levels, then tries each level on 30 calendars. Pick a start date from Monday through Friday. Keep all five weekdays or take the same weekday off each week. If the start date is a day off, begin on the next school day. Each calendar also includes a seven-weekday break after day 87.

The script checks for repeated assignments, missed sittings and prerequisites taught too late. The continuous run checks prerequisites from earlier grades too. It assumes the family ticks everything offered on each teaching day. A separate test in `packages/content/tests/year.test.ts` ticks only lessons and checks, so a day with only reading, movement or practice can't strand the plan.

## Checking an interruption

In Safari I chose age three, opened Book Buddies and picked the upside-down book. After trying again and moving to the front-cover question, I reloaded. The question returned with an offer to start over. Progress still showed zero lessons complete. I ticked the first day of Book Buddies on Saturday and switched to Grade 8. The school record still showed 12 minutes of Pre-K 3 on Saturday.

The storage tests simulate a full device and two copies of a school record. If a save fails, the latest changes can be lost when the tab closes. Keep the tab open and use **Try saving again** after making space. The tests use synthetic records and a local server. They don't measure a real family's device capacity or verify a production account.
