# Spec Delta

## MODIFIED Requirements

### Requirement: Recoverable habit forms

The Habits view SHALL associate input errors with the affected fields, preserve drafts after failed saves while access remains valid, and make failed loads and mutations recoverable. It SHALL show a successful change only after confirmation from the API. Loss of protected access SHALL discard drafts.

#### Scenario: Save fails and the owner retries

- **WHEN** a quantity save fails with a recoverable service error and the owner retries with the same value
- **THEN** the draft remains available during recovery and the saved value is shown after the API confirms the retry

#### Scenario: Access ends during a correction

- **WHEN** saving a history correction returns `401` or `403` for the current session
- **THEN** the private history and draft disappear and the app shows the corresponding sign-in or denied state
- **AND** a subsequent session does not restore the discarded draft
