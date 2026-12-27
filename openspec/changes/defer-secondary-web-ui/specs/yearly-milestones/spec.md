# Yearly Milestones Spec Delta

## ADDED Requirements

### Requirement: Load the Year view on selection

The SPA SHALL defer the Year view's JavaScript and milestone requests until the verified owner selects Year. When the selection needs a milestone read, that read SHALL be able to start while the view code loads. The view switch SHALL remain accessible during loading and code load failures.

#### Scenario: Open Planner and stay on Week

- **WHEN** the verified owner opens `/planner` with a cold browser cache and stays on Week
- **THEN** Week loads and the browser requests neither the Year view's JavaScript nor milestone data

#### Scenario: Select Year on a slow connection

- **WHEN** the owner activates Year, the Year view code is delayed, and a milestone read is needed
- **THEN** the milestone request starts while the code is pending and the page announces that Year is loading
- **AND** the owner can return to Week with the previous week's selection intact

#### Scenario: Year code is unavailable

- **WHEN** the Year view code fails to load after the owner selects Year
- **THEN** Planner identifies the loading failure and offers a way back to Week
