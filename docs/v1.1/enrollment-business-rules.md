# Enrollment rules — V1.1
Student account registration is free, independent of any course purchase. Email verification activates the eligible student account through the approved registration flow.
Existing enroll_free_course RPC already inserts approved enrollments immediately for active verified students, provided a published free course has a batch with capacity. No educator approval is required. The database status approved means active access; retain it for compatibility with existing academic RLS.
No batch capacity: return full, without charging or promising a seat. Existing historical pending/rejected/withdrawn records are not silently upgraded.
Future paid course or test series: a server-verified successful order grants access atomically and idempotently, subject to capacity and entitlement rules. Payment pending is an order state, not an active enrollment. Free previews must not grant full paid access. Complimentary grants require authorized staff. Refund and expiry revoke applicable entitlement without deleting learning records.
Live payment collection remains disabled until provider integration, security, reconciliation and policy approval are tested.
