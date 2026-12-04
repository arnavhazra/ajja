# ADR 0001: Use direct enquiry instead of checkout

## Decision

The public catalogue does not implement a cart or online payment flow. Collectors enquire directly with the studio.

## Consequences

The system avoids payment compliance, inventory race conditions, and premature checkout promises. The tradeoff is manual operator follow-up for availability and sale terms.

## Alternatives rejected

A small checkout was rejected because one-of-a-kind artwork sales require human confirmation of availability, condition, delivery, and payment terms.
