# Spec Delta: system-health

## Purpose

Defines the API health surface used for liveness checks, uptime monitoring, and the scaffold's end-to-end proof that the deployed pipeline works.

## ADDED Requirements

### Requirement: Health endpoint reports service liveness

The API SHALL respond to `GET /api/health` with HTTP 200 and a JSON body that includes a successful `status` value, the service name, and a server-generated timestamp. The response MUST be served as `application/json`.

#### Scenario: Health check succeeds

- **WHEN** a client sends `GET /api/health`
- **THEN** the API responds with HTTP 200, content type `application/json`, and a body containing `status` set to a success value, a service name, and an ISO-8601 timestamp

#### Scenario: Health endpoint allows unauthenticated access

- **WHEN** a client sends `GET /api/health` without any credentials
- **THEN** the API responds with HTTP 200 (health is a public, unauthenticated surface)
