# Resolve weekday templates by date

A future task may already be done when the owner stops its template. We derive each week's occurrences from dated template changes and save only individual exceptions, including the title at completion. This keeps earlier weeks intact and lets completed or individually renamed tasks survive as one-offs without creating an unbounded series of future tasks.

## Surviving work after a stop

On and after a template's stop date, an unskipped occurrence survives as an independent one-off only when it has something of its own: a completion, an individual title or an individual tag selection. An explicit empty selection counts. Skipped occurrences and untouched occurrences disappear from those dates.

A survivor keeps the title and tags it showed immediately before the stop. Its own values always win. A tag-only survivor has no title of its own, and an inherited selection would otherwise follow later template edits, so a stop keeps a private dated copy of the canceled portion of each schedule in the template document: the title and tags in effect at the stop date, then the later change points up to the previous stop. A survivor reads only the values it lacks from that copy. The copy never creates tasks and never appears as an upcoming change. When a later stop moves the boundary earlier, its new portion is added in front and the earlier portions stay untouched.

Completion freezes the tags in effect, like the title, until the task is reopened. The first independent save of a survivor writes its resolved title and tags into the ordinary one-off record, after which template data is no longer read for it.

Titles and tags have separate change dates. A rename never resets the tags, and a tag change never resets the title, including for the copies a stop keeps.
