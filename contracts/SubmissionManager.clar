(define-constant ERR-NOT-AUTHORIZED (err u100))
(define-constant ERR-BOUNTY-NOT-FOUND (err u101))
(define-constant ERR-SUBMISSION-EXISTS (err u102))
(define-constant ERR-INVALID-STATUS (err u103))
(define-constant ERR-INVALID-EVIDENCE-HASH (err u104))
(define-constant ERR-INVALID-BOUNTY-ID (err u105))
(define-constant ERR-INVALID-SOLVER (err u106))
(define-constant ERR-INVALID-SUBMISSION-TIME (err u107))
(define-constant ERR-SUBMISSION_NOT_FOUND (err u108))
(define-constant ERR-INVALID-UPDATE (err u109))
(define-constant ERR-DEADLINE_PASSED (err u110))
(define-constant ERR-INSUFFICIENT-REPUTATION (err u111))
(define-constant ERR-INVALID-PROOF_TYPE (err u112))
(define-constant ERR-INVALID-LOCATION_DATA (err u113))
(define-constant ERR-INVALID-ADDITIONAL_DATA (err u114))
(define-constant ERR-MAX_SUBMISSIONS_EXCEEDED (err u115))
(define-constant ERR-INVALID-PROOF_LENGTH (err u116))
(define-constant ERR-AUTHORITY_NOT_SET (err u117))
(define-constant ERR-INVALID_AUTHORITY (err u118))
(define-constant ERR-SUBMISSION_LOCKED (err u119))
(define-constant ERR-INVALID_CURRENCY (err u120))

(define-data-var submission-counter uint u0)
(define-data-var max-submissions-per-bounty uint u50)
(define-data-var submission-fee uint u100)
(define-data-var authority-contract (optional principal) none)
(define-data-var min-reputation-required uint u10)

(define-map submissions
  { submission-id: uint }
  {
    bounty-id: uint,
    solver: principal,
    evidence-hash: (buff 32),
    submission-time: uint,
    status: (string-ascii 20),
    proof-type: (string-ascii 20),
    location-data: (optional (buff 64)),
    additional-data: (optional (string-utf8 256)),
    reputation-at-submit: uint
  }
)

(define-map submissions-by-bounty
  { bounty-id: uint }
  (list 50 uint)
)

(define-map submission-updates
  { submission-id: uint }
  {
    update-time: uint,
    updater: principal,
    new-status: (string-ascii 20),
    reason: (optional (string-utf8 128))
  }
)

(define-read-only (get-submission (id uint))
  (map-get? submissions { submission-id: id })
)

(define-read-only (get-submission-updates (id uint))
  (map-get? submission-updates { submission-id: id })
)

(define-read-only (get-submissions-for-bounty (bounty-id uint))
  (map-get? submissions-by-bounty { bounty-id: bounty-id })
)

(define-private (validate-bounty-id (id uint))
  (if (> id u0)
      (ok true)
      (err ERR-INVALID-BOUNTY-ID))
)

(define-private (validate-evidence-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
      (ok true)
      (err ERR-INVALID-EVIDENCE-HASH))
)

(define-private (validate-solver (solver principal))
  (if (not (is-eq solver 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-INVALID-SOLVER))
)

(define-private (validate-submission-time (time uint))
  (if (>= time block-height)
      (ok true)
      (err ERR-INVALID-SUBMISSION-TIME))
)

(define-private (validate-status (status (string-ascii 20)))
  (if (or (is-eq status "pending") (is-eq status "approved") (is-eq status "rejected"))
      (ok true)
      (err ERR-INVALID-STATUS))
)

(define-private (validate-proof-type (proof (string-ascii 20)))
  (if (or (is-eq proof "photo") (is-eq proof "report") (is-eq proof "gps"))
      (ok true)
      (err ERR-INVALID-PROOF_TYPE))
)

(define-private (validate-location-data (data (optional (buff 64))))
  (match data d
    (if (<= (len d) u64)
        (ok true)
        (err ERR-INVALID-LOCATION_DATA))
    (ok true))
)

(define-private (validate-additional-data (data (optional (string-utf8 256))))
  (match data d
    (if (<= (len d) u256)
        (ok true)
        (err ERR-INVALID-ADDITIONAL_DATA))
    (ok true))
)

(define-private (validate-reputation (rep uint))
  (if (>= rep (var-get min-reputation-required))
      (ok true)
      (err ERR-INSUFFICIENT-REPUTATION))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-solver contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY_NOT_SET))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-submissions-per-bounty (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID_UPDATE))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY_NOT_SET))
    (var-set max-submissions-per-bounty new-max)
    (ok true)
  )
)

(define-public (set-submission-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID_UPDATE))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY_NOT_SET))
    (var-set submission-fee new-fee)
    (ok true)
  )
)

(define-public (set-min-reputation-required (new-min uint))
  (begin
    (asserts! (> new-min u0) (err ERR-INVALID_UPDATE))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY_NOT_SET))
    (var-set min-reputation-required new-min)
    (ok true)
  )
)

(define-public (submit-solution
  (bounty-id uint)
  (evidence-hash (buff 32))
  (proof-type (string-ascii 20))
  (location-data (optional (buff 64)))
  (additional-data (optional (string-utf8 256)))
)
  (let (
        (submission-id (+ (var-get submission-counter) u1))
        (bounty-details (contract-call? .BountyRegistry get-bounty-details bounty-id))
        (solver tx-sender)
        (user-details (contract-call? .UserRegistry get-user-details solver))
        (reputation (get reputation user-details))
        (current-submissions (default-to (list) (map-get? submissions-by-bounty { bounty-id: bounty-id })))
        (authority (var-get authority-contract))
      )
    (asserts! (is-some bounty-details) ERR-BOUNTY-NOT-FOUND)
    (asserts! (is-eq (get role user-details) "solver") ERR-NOT-AUTHORIZED)
    (asserts! (< (len current-submissions) (var-get max-submissions-per-bounty)) ERR-MAX_SUBMISSIONS_EXCEEDED)
    (try! (validate-bounty-id bounty-id))
    (try! (validate-evidence-hash evidence-hash))
    (try! (validate-solver solver))
    (try! (validate-proof-type proof-type))
    (try! (validate-location-data location-data))
    (try! (validate-additional-data additional-data))
    (try! (validate-reputation reputation))
    (asserts! (<= block-height (get deadline (unwrap! bounty-details ERR-BOUNTY-NOT-FOUND))) ERR-DEADLINE_PASSED)
    (let ((authority-recipient (unwrap! authority ERR-AUTHORITY_NOT_SET)))
      (try! (stx-transfer? (var-get submission-fee) tx-sender authority-recipient))
    )
    (map-set submissions { submission-id: submission-id }
      {
        bounty-id: bounty-id,
        solver: solver,
        evidence-hash: evidence-hash,
        submission-time: block-height,
        status: "pending",
        proof-type: proof-type,
        location-data: location-data,
        additional-data: additional-data,
        reputation-at-submit: reputation
      }
    )
    (map-set submissions-by-bounty { bounty-id: bounty-id } (append current-submissions submission-id))
    (var-set submission-counter submission-id)
    (print { event: "submission-created", id: submission-id })
    (ok submission-id)
  )
)

(define-public (update-submission-status
  (submission-id uint)
  (new-status (string-ascii 20))
  (reason (optional (string-utf8 128)))
)
  (let ((submission (map-get? submissions { submission-id: submission-id })))
    (match submission sub
      (begin
        (asserts! (is-eq tx-sender (contract-call? .VerificationManager get-verifier)) ERR-NOT-AUTHORIZED)
        (try! (validate-status new-status))
        (asserts! (not (is-eq (get status sub) new-status)) ERR-INVALID_UPDATE)
        (asserts! (not (is-eq (get status sub) "approved")) ERR-SUBMISSION_LOCKED)
        (asserts! (not (is-eq (get status sub) "rejected")) ERR-SUBMISSION_LOCKED)
        (map-set submissions { submission-id: submission-id }
          (merge sub { status: new-status })
        )
        (map-set submission-updates { submission-id: submission-id }
          {
            update-time: block-height,
            updater: tx-sender,
            new-status: new-status,
            reason: reason
          }
        )
        (print { event: "submission-updated", id: submission-id })
        (ok true)
      )
      ERR-SUBMISSION_NOT_FOUND
    )
  )
)

(define-public (get-submission-count)
  (ok (var-get submission-counter))
)

(define-public (check-submission-existence (id uint))
  (ok (is-some (map-get? submissions { submission-id: id })))
)