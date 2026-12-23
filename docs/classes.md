# Classes, assignments and grading

This is the design (RFC) behind classes, with what is built today.

## Ownership and permissions

| Action | Teacher (class owner) | Enrolled learner | Anyone else |
| --- | --- | --- | --- |
| See class, assignments, learner list | yes | own assignments only | no |
| Join with the code | - | - | signed in, with the current code |
| Replace code, remove learner, set extra time | yes | no | no |
| Start an assignment attempt | - | one | no |
| Mark typed answers, export gradebook | yes | no | no |
| Read an attempt | yes | own | no |

Anonymous event play is a separate participation policy. A team roster address is not identity.

## Invitations

A join code works for 30 days, or until the teacher replaces it. Replaying an old or expired code
fails. Codes made before expiry existed have no date until replaced. Joining twice changes nothing. Removing a learner blocks new attempts; finished attempts
stay with the session. Deleting a class closes its open assignments.

## Lifecycle

| State | Stored as | Learner sees |
| --- | --- | --- |
| Draft | a quiz with no assignment | nothing |
| Published | scheduled session with `classId`, before `opensAt` | title and due date |
| Open | between `opensAt` and `closesAt` | questions, one timer at a time |
| Submitted | the learner answered everything | own answers, if the quiz allows |
| Closed | after `closesAt` or ended by the teacher | results by quiz policy |
| Feedback released | the answer policy allows it | correct answers, explanations, marker's comment |

The questions are copied onto the session at launch (the snapshot), so later edits to the quiz do
not change an assignment. Results links use the session id, which is never reused.

## Deadlines and late work

- Server time decides. `dueAt` is the due instant, `closesAt` adds up to 30 late days.
- An answer after `dueAt` is accepted and marked late. After `closesAt` it is refused, including
  for attempts already started.
- Dates are stored as instants. Class pages show them in UTC; the player screen uses local time.

## Extra time

The teacher sets 0 to 200 percent per learner. It is copied onto the attempt when it starts, so
reconnects and other app instances agree and later changes do not affect a running attempt. It
stretches question timers and the speed bonus window, not the due date. Only the teacher sees it.

## Marking typed answers

Rubric lines and points are set on the question. Only the quiz owner marks. Saving replaces the
previous mark and comment, adjusts the attempt score, and leaves the learner's text unchanged.
Marks and comments become visible under the same rule as correct answers.

The assignment score is the game score (including speed bonus) plus hand marks. Designed and not
built: draft marks that are published together, and an audit row per change (who, when, old and
new points). Both need schema changes.

## Gradebook CSV

One row per enrolled learner, sorted by name. Columns, in order: `learner_id`, `learner`, `email`
(only if asked for), then one per assignment, oldest first, headed `title (date) [session id]`.

| Cell | Meaning |
| --- | --- |
| empty | never started |
| `80` | score, everything answered |
| `80 (incomplete)` | some questions unanswered |
| `80 (ungraded)` | a typed answer still needs marking |
| `80 (late)` | at least one answer after the due time |

States combine, for example `40 (incomplete, late)`. An amended mark changes the score on the
next export. Comments, tokens and extra time are never exported. Text that a spreadsheet would
run as a formula is escaped.
