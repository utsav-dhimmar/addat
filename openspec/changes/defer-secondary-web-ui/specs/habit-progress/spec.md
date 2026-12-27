# Habit Progress Spec Delta

## ADDED Requirements

### Requirement: Load the heatmap on expansion

The SPA SHALL defer the heatmap's JavaScript until the owner expands Streaks and heatmap. The heatmap code and any required lifetime history read SHALL load independently after expansion. The section SHALL provide accessible loading and recovery feedback while Today and the correction controls remain usable.

#### Scenario: Browse with progress collapsed

- **WHEN** the verified owner opens Habits with a cold browser cache and keeps Streaks and heatmap collapsed
- **THEN** the browser requests neither the heatmap's JavaScript nor lifetime history
- **AND** Today and History remain usable

#### Scenario: Expand before the heatmap code is available

- **WHEN** the owner expands Streaks and heatmap on a slow connection and no fresh lifetime result is available
- **THEN** the browser starts the selected habit's lifetime read while the heatmap code is pending
- **AND** the section identifies the loading state

#### Scenario: Heatmap code is unavailable

- **WHEN** the heatmap code fails to load
- **THEN** the section identifies the failure and can be collapsed without losing the selected habit or correction draft
