# continuous-integration Specification

## Purpose

Defines how the continuous integration workflow must run, independently of what it verifies, so that code executed by the job cannot use the job to change the repository and cannot come from an unreviewed third-party commit.

## Requirements

### Requirement: Least-privilege CI job token

The CI workflow SHALL grant its job only read access to repository contents, whatever the repository's default workflow permissions are, and SHALL NOT leave the job's token stored in the checked-out repository.

#### Scenario: Dependency code runs in the CI job

- **WHEN** a dependency's install script or a build tool runs during the CI job
- **THEN** it finds no stored Git credential in the checkout
- **AND** the job's token cannot write to repository contents

#### Scenario: CI verifies with read-only access

- **WHEN** a push or pull request triggers the workflow
- **THEN** lint, type check, tests, build, route-generation and OpenAPI validation all complete with the restricted token

### Requirement: Third-party actions run from a pinned commit

Every third-party action the CI workflow uses SHALL be referenced by its full-length commit SHA with its release name recorded beside it. A pinned commit SHALL change only through a merged pull request.

#### Scenario: An action's major tag moves

- **WHEN** the maintainer of a used action moves the major tag that the workflow used to reference
- **THEN** the CI job keeps running the pinned commit until a pull request updates the pin

#### Scenario: A pin update is proposed

- **WHEN** a new release of a pinned action is published
- **THEN** an automated pull request proposes the new commit SHA with its release name
- **AND** the workflow file on the main branch stays unchanged until that pull request is merged
