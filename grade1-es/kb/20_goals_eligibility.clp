;;; =====================================================================
;;;  20 Goals, eligibility and red-flag rules (domain knowledge)
;;; =====================================================================

;;; ---------- Goals ----------

(defrule G1-initial-goals
  "For every chosen school: check eligibility, find the categories, and try the proximity category."
  (declare (salience 90))
  (selected (school ?s))
  =>
  (assert (goal (name eligibility) (school ?s))
          (goal (name screen) (school ?s))
          (goal (name proximity) (school ?s))))

(defrule G2-past-pupil-goal
  "A parent studied at the school -> try the past-pupil category."
  (declare (salience 40))
  (selected (school ?s))
  (datum (attr pp) (school ?s) (value yes))
  =>
  (assert (goal (name past-pupil) (school ?s))))

(defrule G3-sibling-goal
  "A sibling studies at the school -> try the sibling category."
  (declare (salience 40))
  (selected (school ?s))
  (datum (attr sib) (school ?s) (value yes))
  =>
  (assert (goal (name sibling) (school ?s))))

(defrule G4a-staff-goal
  "A parent is education staff -> try the staff category."
  (declare (salience 40))
  (selected (school ?s))
  (datum (attr parent-job) (value school-staff))
  =>
  (assert (goal (name staff) (school ?s))))

(defrule G4b-officer-goal
  "A parent is a transferred government officer -> try the officer category."
  (declare (salience 40))
  (selected (school ?s))
  (datum (attr parent-job) (value transferred-officer))
  =>
  (assert (goal (name officer) (school ?s))))

(defrule G5-abroad-goal
  "The family returned from abroad -> try the abroad category."
  (declare (salience 40))
  (selected (school ?s))
  (datum (attr abroad) (value yes))
  =>
  (assert (goal (name abroad) (school ?s))))

;;; ---------- Eligibility (red flags: highest priority) ----------

(defrule EL1-age-not-eligible
  "RED FLAG: the child must be born between 1 Feb (year-6) and 31 Jan (year-5)."
  (declare (salience 60))
  (datum (attr child-dob) (value ?d))
  (config (name admission-year) (value ?y))
  (test (or (< ?d (+ (* (- ?y 6) 10000) 201))
            (> ?d (+ (* (- ?y 5) 10000) 131))))
  =>
  (assert (ineligible (school global) (rule EL1-age-not-eligible)
            (reason (str-cat "The child is not the right age for Grade 1 in " ?y
                             ". Children born from 1 Feb " (- ?y 6) " to 31 Jan " (- ?y 5) " are eligible.")))
          (flag (severity critical) (rule EL1-age-not-eligible)
            (text (str-cat "Not eligible for Grade 1 admission in " ?y " because of the child's age.")))))

(defrule EL2-gender-mismatch
  "RED FLAG: boys' schools do not admit girls and girls' schools do not admit boys."
  (declare (salience 60))
  (selected (school ?s))
  (school (id ?s) (name ?n) (gender ?g&boys|girls))
  (datum (attr child-gender) (value ?cg))
  (test (or (and (eq ?g boys) (eq ?cg girl)) (and (eq ?g girls) (eq ?cg boy))))
  =>
  (assert (ineligible (school ?s) (rule EL2-gender-mismatch)
            (reason (str-cat ?n " admits only " ?g ".")))
          (flag (school ?s) (severity critical) (rule EL2-gender-mismatch)
            (text (str-cat ?n " admits only " ?g ", so it is not an option for this child.")))))

(defrule EL3-medium-not-offered
  "RED FLAG: the school must offer Grade 1 in the chosen medium."
  (declare (salience 60))
  (selected (school ?s))
  (school (id ?s) (name ?n) (media $?m))
  (datum (attr medium) (value ?med))
  (test (not (member$ ?med ?m)))
  =>
  (assert (ineligible (school ?s) (rule EL3-medium-not-offered)
            (reason (str-cat ?n " does not offer Grade 1 in " ?med " medium.")))
          (flag (school ?s) (severity critical) (rule EL3-medium-not-offered)
            (text (str-cat ?n " does not offer Grade 1 in " ?med " medium.")))))

(defrule RF1-no-residence-proof
  "WARNING: no register years, no residence document and no supporting documents."
  (declare (salience 60))
  (datum (attr register-years) (value 0))
  (datum (attr ownership) (value none))
  (datum (attr support-docs) (value 0|ignored))
  =>
  (assert (flag (severity warning) (rule RF1-no-residence-proof)
            (text "There is no proof of residence. A proximity application is very likely to be rejected."))))
