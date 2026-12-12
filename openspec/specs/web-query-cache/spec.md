# web-query-cache Specification

## Purpose

Reduce repeated requests during navigation while keeping saved changes visible and private data isolated by verified session.

## Requirements

### Requirement: Reuse recent reads within a verified session

The SPA SHALL treat successful habit list, history range and tag catalog reads as fresh for 60 seconds within the same verified session unless invalidated or explicitly refreshed. This window MUST NOT suppress session verification or health checks.

#### Scenario: Return before expiry

- **WHEN** the owner revisits the same list or history range 30 seconds after a successful read without intervening changes
- **THEN** the SPA displays the cached data without repeating that request

#### Scenario: Return after expiry

- **WHEN** the owner reopens the same view at least 60 seconds after the last successful read
- **THEN** the SPA requests updated data

#### Scenario: Explicit history refresh

- **WHEN** the owner refreshes a loaded range while it is fresh
- **THEN** the SPA requests that range again and leaves other fresh ranges untouched

#### Scenario: New session within the window

- **WHEN** a verified session ends and the owner returns within 60 seconds
- **THEN** the SPA verifies access again and neither reuses previous private results nor restores them from late responses

#### Scenario: Revisit public status

- **WHEN** a visitor reopens the status view within 60 seconds of a successful check
- **THEN** the SPA requests the current health result

### Requirement: Refresh related reads after successful writes

The SPA SHALL invalidate only the current verified session's affected feature data upon a successful write, regardless of freshness. Active affected reads SHALL refresh immediately and inactive affected reads SHALL refresh when next opened.

#### Scenario: Habit or entry saved

- **WHEN** a habit or entry write succeeds with today's list open and history cached
- **THEN** today's list refreshes and cached habit history becomes stale while the tag catalog remains untouched

#### Scenario: Catalog changed

- **WHEN** a tag creation, edit or deletion succeeds
- **THEN** the open catalog refreshes without invalidating habit reads
- **AND** a confirmed deletion disappears immediately while the refresh is pending

#### Scenario: Rejected edit

- **WHEN** an edit fails validation while the session remains valid
- **THEN** the SPA preserves the last confirmed data without triggering a success refresh
