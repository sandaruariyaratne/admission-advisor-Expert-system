;;; =====================================================================
;;;  50 Ranking the alternatives (conflict resolution between solutions)
;;;     and advice (forward chaining: facts -> recommendations)
;;; =====================================================================

;;; ---------- Ranking strategies ----------

(defrule RK1-highest-chance
  "Rank schools by certainty of admission = chance x confidence (highest first)."
  (declare (salience -50))
  (strategy (ranking highest-chance))
  (best (school ?s) (cf ?x))
  (not (rank-key (school ?s)))
  =>
  (assert (rank-key (school ?s) (value ?x) (basis "highest certainty first"))))

(defrule RK2-my-preference
  "Rank schools in the parent's order of preference."
  (declare (salience -50))
  (strategy (ranking my-preference))
  (best (school ?s))
  (selected (school ?s) (preference ?p))
  (not (rank-key (school ?s)))
  =>
  (assert (rank-key (school ?s) (value (- 100 ?p)) (basis "my preference first"))))

(defrule RK3-least-competition
  "Rank schools by places per applicant (least competitive first)."
  (declare (salience -50))
  (strategy (ranking least-competition))
  (best (school ?s))
  (school (id ?s) (places ?pl) (applicants ?ap))
  (not (rank-key (school ?s)))
  =>
  (assert (rank-key (school ?s) (value (/ ?pl (max 1 ?ap))) (basis "least competition first"))))

(defrule RK4-nearest-first
  "Rank schools by the number of closer schools (nearest first)."
  (declare (salience -50))
  (strategy (ranking nearest-first))
  (best (school ?s))
  (datum (attr closer) (school ?s) (value ?n))
  (not (rank-key (school ?s)))
  =>
  (assert (rank-key (school ?s) (value (- 0 (num ?n))) (basis "nearest school first"))))

;;; ---------- Advice ----------

(defrule AD1-strong-option
  "Recommend schools with a good certainty."
  (declare (salience -70))
  (best (school ?s) (category ?c) (cf ?x&:(>= ?x 0.6)))
  (option (school ?s) (category ?c) (chance ?ch))
  (school (id ?s) (name ?n))
  =>
  (assert (advice (school ?s) (priority 9) (rule AD1-strong-option)
            (text (str-cat ?n " is a strong option. Apply under the " ?c " category (about "
                           (round (* 100 ?ch)) "% chance).")))))

(defrule AD2-better-than-proximity
  "If another category is better than proximity, recommend it."
  (declare (salience -70))
  (best (school ?s) (category ?c&~proximity) (cf ?x))
  (option (school ?s) (category proximity) (cf ?y&:(< ?y ?x)))
  (school (id ?s) (name ?n))
  =>
  (assert (advice (school ?s) (priority 8) (rule AD2-better-than-proximity)
            (text (str-cat "For " ?n ", apply under the " ?c " category rather than proximity: it gives a better chance.")))))

(defrule AD3-need-backup
  "Low overall chance -> add a less competitive school."
  (declare (salience -70))
  (overall (cf ?x&:(< ?x 0.5)))
  (exists (selected))
  =>
  (assert (advice (priority 10) (rule AD3-need-backup)
            (text (str-cat "Your chance of getting at least one of the chosen schools is only about "
                           (round (* 100 ?x)) "%. Add at least one less competitive school near your home as a backup.")))))

(defrule AD4-register-assumed
  "Electoral register years were assumed."
  (declare (salience -70))
  (datum (attr register-years) (status assumed))
  =>
  (assert (advice (priority 7) (rule AD4-register-assumed)
            (text "Get certified electoral register extracts for the last 5 years (Grama Niladhari / election office). Your marks were estimated with an assumed value."))))

(defrule AD5-register-short
  "Fewer than 5 years on the register loses marks."
  (declare (salience -70))
  (datum (attr register-years) (status given) (value ?y&:(and (numberp ?y) (< ?y 5))))
  =>
  (assert (advice (priority 6) (rule AD5-register-short)
            (text (str-cat "You are on the electoral register for " ?y " of 5 years. Each missing year costs marks, so make sure your registration continues at this address.")))))

(defrule AD6-weak-residence-document
  "A weak residence document lowers proximity marks."
  (declare (salience -70))
  (goal (name proximity))
  (datum (attr ownership) (value ?v&informal-rent|none|owned-unverified))
  (not (advice (rule AD6-weak-residence-document)))
  =>
  (assert (advice (priority 6) (rule AD6-weak-residence-document)
            (text (if (eq ?v owned-unverified)
                   then "Find the deed (or a certified copy) for your house, as it gives full residence-document marks."
                   else "A registered lease or deed gives more residence marks than an informal rental. Consider registering your lease agreement.")))))

(defrule AD7-supporting-documents
  "Few supporting address documents."
  (declare (salience -70))
  (goal (name proximity))
  (datum (attr support-docs) (value ?n&:(or (eq ?n ignored) (and (numberp ?n) (< ?n 3)))))
  (not (advice (rule AD7-supporting-documents)))
  =>
  (assert (advice (priority 5) (rule AD7-supporting-documents)
            (text "Collect more documents showing this address (electricity and water bills, NIC, bank or insurance letters); each adds marks."))))

(defrule AD8-past-pupil-documents
  "Past-pupil applicants need the parent's school records (only for schools the child can attend)."
  (declare (salience -70))
  (datum (attr pp) (school ?s) (value yes))
  (not (ineligible (school ?s)))
  (not (ineligible (school global)))
  (school (id ?s) (name ?n))
  =>
  (assert (advice (school ?s) (priority 5) (rule AD8-past-pupil-documents)
            (text (str-cat "For " ?n ": prepare the parent's school leaving certificate, admission number and certificates of achievements.")))))

(defrule AD9-sibling-documents
  "Sibling applicants need proof of the sibling's enrolment (only for schools the child can attend)."
  (declare (salience -70))
  (datum (attr sib) (school ?s) (value yes))
  (not (ineligible (school ?s)))
  (not (ineligible (school global)))
  (school (id ?s) (name ?n))
  =>
  (assert (advice (school ?s) (priority 5) (rule AD9-sibling-documents)
            (text (str-cat "For " ?n ": prepare the sibling's admission number and a letter from the school confirming enrolment.")))))

(defrule AD10-many-closer-schools
  "Many closer schools cut the distance marks (only when the parent gave the number)."
  (declare (salience -70))
  (goal (name proximity) (school ?s))
  (datum (attr closer) (school ?s) (status given) (value ?k&:(and (numberp ?k) (>= ?k 3))))
  (school (id ?s) (name ?n))
  =>
  (assert (advice (school ?s) (priority 6) (rule AD10-many-closer-schools)
            (text (str-cat ?k " schools are closer to your home than " ?n
                           ", which cuts your distance marks. A nearer school is a safer proximity choice.")))))

(defrule AD11-confirm-assumptions
  "Assumed answers lower the confidence."
  (declare (salience -70))
  (option (confidence ?c&:(< ?c 0.7)))
  (not (advice (rule AD11-confirm-assumptions)))
  =>
  (assert (advice (priority 4) (rule AD11-confirm-assumptions)
            (text "Some answers were assumed or ignored, so the estimates are less certain. Confirm those details to get a more reliable result."))))
