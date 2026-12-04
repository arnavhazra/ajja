# ADR 0002: Authorize inside every desk action

## Decision

Every private server action and API route performs its own authorization check. The `/desk` route layout is navigation, not a security boundary.

## Consequences

Directly invoked endpoints receive the same control as UI-triggered actions. Some checks are repeated, but the enforcement point is explicit and testable.

## Alternatives rejected

Middleware-only protection was rejected because it couples authorization to route shape and is easy to bypass through future endpoint additions.
