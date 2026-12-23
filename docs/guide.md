# Player and host quick guide

## Host

1. Sign in and create a quiz, import a quiz file, or tick Audience poll for no scoring.
2. Add questions. Each has a type, a time limit, points and an optional explanation.
3. Press Present, then pick Live or Scheduled and check the settings summary.
4. Live: show the QR code or read out the six-digit code, then Start. The room reveals when the
   timer ends. You can pause, add 15 seconds, or end the question early. Projector view (top right)
   hides moderation and remove buttons; PageDown or the right arrow advances, P pauses, Escape leaves.
5. Results stay at the permanent link on your dashboard, with CSV export.

## Player

1. Open the join link or enter the code.
2. Pick a name. Choose an answer and lock it in before the timer ends.
3. Lost the connection? Reopen the same link on the same device and you carry on.

## Live and scheduled

| | Live | Scheduled |
| --- | --- | --- |
| Who sets the pace | The host, one question for everyone | Each player, inside an open window |
| Timer | Starts when the host shows the question | Starts when the player opens the question |
| Shield and Attack | Yes | No |
| Pause | Yes | No need |

## Who sees what

| Setting | Choices | Effect |
| --- | --- | --- |
| Answers | after each question, at the end, never | When correct answers and explanations are shown |
| Leaderboard | after each question, at the end, never | When players see ranks |
| Participation | anyone, one per device, signed in | Who may join and how many attempts |

The host always sees every response. Players never receive the answer key before the reveal.

## How scoring works

A question is worth 100 points unless you change it. `p` is the question's points, `t` the time
used and `L` the time limit. The server's clock decides `t`; the phone's clock is ignored.

- Speed bonus off: a correct answer earns `p`.
- Speed bonus on: a correct answer earns `round(p x (1 - 0.5 x t / L))`, never less than half.
  The speed bonus can be set for the quiz and overridden per question.
- A wrong or missing answer earns 0.
- Polls, word clouds and scales are not scored. Typed answers are scored against your accepted
  list, or marked by hand.

With `p = 100` and `L = 20` seconds:

| Answer | Speed bonus | Points |
| --- | --- | --- |
| Correct at 5 s | on | 88 |
| Correct at 10 s | on | 75 |
| Correct at 20 s | on | 50 |
| Correct at 19 s | off | 100 |
| Wrong at 2 s | either | 0 |
| Poll vote | either | 0 |

### Powerups

Each player gets one to three charges for the whole game.

| Powerup | Effect | Example, 100 point question |
| --- | --- | --- |
| Double up | Doubles a correct answer | Asha is correct for 88 and scores 176 |
| Safety net | A wrong answer earns a third | Ben is wrong and scores 33 |
| Shield (live) | Blocks attacks aimed at you on this question | Cara is attacked and loses nothing |
| Attack (live) | Takes the target's points if they are right, otherwise up to 33 of their score | Dev attacks Asha, who is right for 88: Dev gains 88 and Asha keeps none of it |

Points and attacks are applied at the reveal, which is also when players learn the result.

## Recipe: five-question community trivia

Create a quiz called Town Hall Trivia with these multiple choice questions, 20 seconds and 100
points each. The correct option is in bold.

| Question | Options |
| --- | --- |
| How many minutes are in three hours? | 120, 150, **180**, 200 |
| Which of these is a prime number? | 21, 27, **31**, 39 |
| What is the largest ocean? | Atlantic, **Pacific**, Indian, Arctic |
| How many sides has a hexagon? | 5, **6**, 7, 8 |
| Which gas do plants take in? | Oxygen, Nitrogen, **Carbon dioxide**, Helium |

1. Enter the questions in the builder and mark the correct options.
2. Present, Live, with answers and leaderboard after each question.
3. Join from two browser profiles (or one private window) as "Asha" and "Ben".
4. Play all five.

Check: no option is marked correct before the reveal; after it, both players see the right
answer and their points; the leaderboard orders them by score; with leaderboard set to never,
neither sees ranks.

## Recipe: scheduled practice

This is practice, not a proctored assessment.

1. Make a three-question quiz (for example the first three above).
2. Present, Scheduled. Open in five minutes, close in thirty. Answers at the end, leaderboard
   never, participation one per device.
3. Before the window: "Asha" opens the link and is told when it opens.
4. In the window: she answers two questions, closes the tab, reopens it and resumes at the third.
   A question's timer keeps running once it has been opened.
5. "Ben" plays in a second profile. Each sees their own answers after finishing.
6. After closing: a third profile cannot start, and results remain at the permanent link.

For due dates, late work and extra time, use a [class assignment](classes.md). Reminders and
certificates do not exist.

## Recipe: audience poll workshop

Tick Audience poll. Nobody is scored and no leaderboard is shown.

| Step | Type | Prompt | Facilitator says |
| --- | --- | --- | --- |
| 1 | Word cloud | One word for how you use spreadsheets | Read out two words that surprise you |
| 2 | Poll | Which would help most: templates, formulas, charts, sharing | Pick the next topic from the bars |
| 3 | Scale 1 to 5 | How confident are you now? | Compare with the start |
| 4 | Typed answer | What will you try this week? | Read a few aloud at the end |

Start each question, wait for the count to stop rising, end it early, talk, then press Next. The
projected screen shows totals, words and averages, never who sent them. The host's results page
lists responses by name, so say so before step 4.

Keyboard: players Tab to an option or field, press Space or Enter to choose, then Tab to "Lock in
my answer" and press Enter. Future ideas such as anonymous typed answers are not in the product.

## Roster check is not proof of identity

Team roster email matching checks that the typed address is listed for the team. It does not
prove the person owns that mailbox. For assessed work use a class assignment, which requires a
signed-in, enrolled account.
