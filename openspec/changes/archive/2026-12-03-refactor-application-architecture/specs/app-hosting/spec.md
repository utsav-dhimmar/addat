# Spec Delta

## ADDED Requirements

### Requirement: Single local environment file

The supported local workflow SHALL use the ignored repository-root `.env` as the sole environment file for the SPA and Worker. The repository SHALL provide one root `.env.example` with placeholder values and identify which settings are browser-visible and which belong to the Worker.

#### Scenario: Configure both apps from the root

- **WHEN** a developer copies the root template to `.env`, supplies local Firebase settings, and runs the root development command
- **THEN** the SPA can initialize Google sign-in and the local Worker can verify the configured owner's session without a workspace dotenv or Wrangler `.dev.vars` file

#### Scenario: Enable documentation locally

- **WHEN** the developer enables documentation for development in the root `.env` and starts the apps
- **THEN** both documentation URLs respond through the local web origin

### Requirement: Worker configuration stays server-side

Browser artifacts SHALL contain only the designated public Firebase configuration. Deployed Worker settings and secrets SHALL be supplied through Cloudflare bindings independently of the local `.env`.

#### Scenario: Build the browser with local configuration present

- **WHEN** the SPA is built with public Firebase settings and an owner UID in the root `.env`
- **THEN** the SPA receives the public Firebase settings and its assets exclude the owner UID and other Worker-only values

#### Scenario: Run a deployed Worker

- **WHEN** the application runs on Cloudflare
- **THEN** owner authorization and documentation availability use deployed Worker bindings, with the existing fail-closed behavior when required settings are absent
