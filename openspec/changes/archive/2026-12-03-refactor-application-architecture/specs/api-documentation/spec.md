# Spec Delta

## ADDED Requirements

### Requirement: OpenAPI contract generated from the active API

The published OpenAPI document SHALL derive operation paths, methods, query parameters, response schemas and status codes, and authentication requirements from the operation definitions and validation contracts used by the application.

#### Scenario: Retrieve the generated contract

- **WHEN** a client requests `GET /openapi.yaml` in an enabled non-production environment
- **THEN** the response is valid OpenAPI YAML served as `application/yaml` and describes the public health and week-info operations and the bearer-protected session operation

#### Scenario: Update a registered operation or shared schema

- **WHEN** a documented operation or one of its validation contracts changes and the application is rebuilt
- **THEN** the served document reflects the change without a separate edit to an OpenAPI document

#### Scenario: Access generated documentation when disabled

- **WHEN** a client requests either documentation URL in production or without valid explicit enablement
- **THEN** the Worker returns HTTP 404

#### Scenario: Publish a create, update, or delete operation

- **WHEN** a create, update, or delete operation is registered with the API
- **THEN** the published request contract describes the same inputs and constraints used by the SPA and API, including identifiers, required fields, and a request body when the operation defines one
