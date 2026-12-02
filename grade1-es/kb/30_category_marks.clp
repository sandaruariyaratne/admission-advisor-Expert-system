;;; =====================================================================
;;;  30 Marks rules for each admission category (domain knowledge)
;;;  Each rule adds one marks component. Its certainty (cf) is the
;;;  certainty of the fact it used: 1.0 if given, lower if assumed.
;;; =====================================================================

;;; ---------------- Proximity (residence) category ----------------

(defrule P1-electoral-register
  "Proximity: marks for each of the last 5 years on the electoral register."
  (declare (salience 20))
  (goal (name proximity) (school ?s))
  (datum (attr register-years) (value ?y) (cf ?c))
  =>
  (bind ?k (cfg p-register-per-year))
  (bind ?n (clamp (num ?y) 0 5))
  (assert (marks (school ?s) (category proximity) (rule P1-electoral-register)
            (points (* ?k ?n)) (max-points (* ?k 5)) (cf ?c)
            (text (str-cat ?n " of the last 5 years on the electoral register x " ?k " marks")))))

(defrule P2b-ownership-from-follow-up
  "Residence document unknown -> infer it from the easier follow-up question (owns the house?)."
  (declare (salience 95))
  (answer (attr ownership) (value unknown))
  (datum (attr owns-house) (value ?o))
  (not (datum (attr ownership)))
  =>
  (if (eq ?o yes)
   then (assert (datum (attr ownership) (value owned-unverified) (cf 0.7) (status inferred)
                  (note "You said the house is yours but did not know the document, so it is counted as an unverified ownership document.")))
   else (assert (datum (attr ownership) (value none) (cf 0.9) (status inferred)
                  (note "You said the house is not yours and did not know of a lease, so no residence document is counted.")))))

(defrule P2-residence-document
  "Proximity: marks for the document that proves residence (deed, lease, ...)."
  (declare (salience 20))
  (goal (name proximity) (school ?s))
  (datum (attr ownership) (value ?v) (cf ?c))
  =>
  (bind ?pts (cfg (sym-cat own- ?v)))
  (if (not (numberp ?pts)) then (bind ?pts 0))
  (assert (marks (school ?s) (category proximity) (rule P2-residence-document)
            (points ?pts) (max-points (cfg own-parent-deed)) (cf ?c)
            (text (str-cat "Residence document: " ?v)))))

(defrule P3-supporting-documents
  "Proximity: 1 mark per additional address document, up to 5."
  (declare (salience 20))
  (goal (name proximity) (school ?s))
  (datum (attr support-docs) (value ?n) (cf ?c))
  =>
  (bind ?k (cfg p-support-per-doc))
  (bind ?d (clamp (num ?n) 0 5))
  (assert (marks (school ?s) (category proximity) (rule P3-supporting-documents)
            (points (* ?k ?d)) (max-points (* ?k 5)) (cf ?c)
            (text (str-cat ?d " supporting address document(s)")))))

(defrule P4-distance
  "Proximity: distance marks, minus a deduction for each government school closer to home."
  (declare (salience 20))
  (goal (name proximity) (school ?s))
  (datum (attr closer) (school ?s) (value ?n) (cf ?c))
  =>
  (bind ?base (cfg p-distance-base)) (bind ?d (cfg p-closer-deduction))
  (assert (marks (school ?s) (category proximity) (rule P4-distance)
            (points (max 0 (- ?base (* ?d (num ?n))))) (max-points ?base) (cf ?c)
            (text (str-cat ?base " distance marks - " ?d " x " (num ?n) " closer school(s)")))))

;;; ---------------- Past-pupil category ----------------

(defrule PP1-years-studied
  "Past pupil: marks for each year the parent studied at the school."
  (declare (salience 20))
  (goal (name past-pupil) (school ?s))
  (datum (attr pp-years) (school ?s) (value ?y) (cf ?c))
  =>
  (bind ?k (cfg pp-per-year)) (bind ?n (clamp (num ?y) 0 13))
  (assert (marks (school ?s) (category past-pupil) (rule PP1-years-studied)
            (points (* ?k ?n)) (max-points (* ?k 13)) (cf ?c)
            (text (str-cat "Parent studied " ?n " year(s) at the school x " ?k " marks")))))

(defrule PP2-al-at-school
  "Past pupil: marks if the parent sat the A/L from the school."
  (declare (salience 20))
  (goal (name past-pupil) (school ?s))
  (datum (attr pp-al) (school ?s) (value ?v) (cf ?c))
  =>
  (bind ?k (cfg pp-al-points))
  (assert (marks (school ?s) (category past-pupil) (rule PP2-al-at-school)
            (points (if (eq ?v yes) then ?k else 0)) (max-points ?k) (cf ?c)
            (text (if (eq ?v yes) then "Parent sat the A/L from the school"
                   else "A/L not sat from the school (or not known)")))))

(defrule PP3-achievements
  "Past pupil: marks for the parent's highest achievement at the school."
  (declare (salience 20))
  (goal (name past-pupil) (school ?s))
  (datum (attr pp-achieve) (school ?s) (value ?v) (cf ?c))
  =>
  (bind ?pts (cfg (sym-cat pp-ach- ?v)))
  (if (not (numberp ?pts)) then (bind ?pts 0))
  (assert (marks (school ?s) (category past-pupil) (rule PP3-achievements)
            (points ?pts) (max-points (cfg pp-ach-national)) (cf ?c)
            (text (str-cat "Parent's achievements: " ?v)))))

(defrule PP4-past-pupils-association
  "Past pupil: marks for active past pupils' association membership."
  (declare (salience 20))
  (goal (name past-pupil) (school ?s))
  (datum (attr pp-oba) (school ?s) (value ?v) (cf ?c))
  =>
  (bind ?k (cfg pp-oba-points))
  (assert (marks (school ?s) (category past-pupil) (rule PP4-past-pupils-association)
            (points (if (eq ?v yes) then ?k else 0)) (max-points ?k) (cf ?c)
            (text (if (eq ?v yes) then "Active past pupils' association member"
                   else "Not an active association member (or not known)")))))

(defrule PP5-distance
  "Past pupil: distance marks, minus a deduction for each closer school."
  (declare (salience 20))
  (goal (name past-pupil) (school ?s))
  (datum (attr closer) (school ?s) (value ?n) (cf ?c))
  =>
  (bind ?base (cfg pp-distance-base)) (bind ?d (cfg pp-closer-deduction))
  (assert (marks (school ?s) (category past-pupil) (rule PP5-distance)
            (points (max 0 (- ?base (* ?d (num ?n))))) (max-points ?base) (cf ?c)
            (text (str-cat ?base " distance marks - " ?d " x " (num ?n) " closer school(s)")))))

;;; ---------------- Sibling category ----------------

(defrule SB1-sibling-years
  "Sibling: marks for each year the sibling has studied at the school."
  (declare (salience 20))
  (goal (name sibling) (school ?s))
  (datum (attr sib-grade) (school ?s) (value ?g) (cf ?c))
  =>
  (bind ?k (cfg sib-per-grade)) (bind ?n (clamp (num ?g) 0 13))
  (assert (marks (school ?s) (category sibling) (rule SB1-sibling-years)
            (points (* ?k ?n)) (max-points (* ?k 13)) (cf ?c)
            (text (str-cat "Sibling has studied " ?n " year(s) at the school x " ?k " marks")))))

(defrule SB2-electoral-register
  "Sibling: marks for years on the electoral register."
  (declare (salience 20))
  (goal (name sibling) (school ?s))
  (datum (attr register-years) (value ?y) (cf ?c))
  =>
  (bind ?k (cfg sib-register-per-year)) (bind ?n (clamp (num ?y) 0 5))
  (assert (marks (school ?s) (category sibling) (rule SB2-electoral-register)
            (points (* ?k ?n)) (max-points (* ?k 5)) (cf ?c)
            (text (str-cat ?n " of the last 5 years on the electoral register x " ?k " marks")))))

(defrule SB3-distance
  "Sibling: distance marks, minus a deduction for each closer school."
  (declare (salience 20))
  (goal (name sibling) (school ?s))
  (datum (attr closer) (school ?s) (value ?n) (cf ?c))
  =>
  (bind ?base (cfg sib-distance-base)) (bind ?d (cfg sib-closer-deduction))
  (assert (marks (school ?s) (category sibling) (rule SB3-distance)
            (points (max 0 (- ?base (* ?d (num ?n))))) (max-points ?base) (cf ?c)
            (text (str-cat ?base " distance marks - " ?d " x " (num ?n) " closer school(s)")))))

;;; ---------------- Education staff category ----------------

(defrule ST1-service
  "Education staff: marks for the parent's years of service."
  (declare (salience 20))
  (goal (name staff) (school ?s))
  (datum (attr staff-years) (value ?y) (cf ?c))
  =>
  (bind ?k (cfg st-per-year)) (bind ?cap (cfg st-max-service))
  (assert (marks (school ?s) (category staff) (rule ST1-service)
            (points (min ?cap (* ?k (num ?y)))) (max-points ?cap) (cf ?c)
            (text (str-cat (num ?y) " year(s) of service x " ?k " marks (max " ?cap ")")))))

(defrule ST2-works-here
  "Education staff: extra marks if the parent works at this school."
  (declare (salience 20))
  (goal (name staff) (school ?s))
  (datum (attr staff-here) (school ?s) (value ?v) (cf ?c))
  =>
  (bind ?k (cfg st-here-points))
  (assert (marks (school ?s) (category staff) (rule ST2-works-here)
            (points (if (eq ?v yes) then ?k else 0)) (max-points ?k) (cf ?c)
            (text (if (eq ?v yes) then "Parent works at this school" else "Parent works at another school")))))

(defrule ST3-electoral-register
  "Education staff: marks for years on the electoral register."
  (declare (salience 20))
  (goal (name staff) (school ?s))
  (datum (attr register-years) (value ?y) (cf ?c))
  =>
  (bind ?k (cfg st-register-per-year)) (bind ?n (clamp (num ?y) 0 5))
  (assert (marks (school ?s) (category staff) (rule ST3-electoral-register)
            (points (* ?k ?n)) (max-points (* ?k 5)) (cf ?c)
            (text (str-cat ?n " of the last 5 years on the electoral register x " ?k " marks")))))

(defrule ST4-distance
  "Education staff: distance marks, minus a deduction for each closer school."
  (declare (salience 20))
  (goal (name staff) (school ?s))
  (datum (attr closer) (school ?s) (value ?n) (cf ?c))
  =>
  (bind ?base (cfg st-distance-base)) (bind ?d (cfg st-closer-deduction))
  (assert (marks (school ?s) (category staff) (rule ST4-distance)
            (points (max 0 (- ?base (* ?d (num ?n))))) (max-points ?base) (cf ?c)
            (text (str-cat ?base " distance marks - " ?d " x " (num ?n) " closer school(s)")))))

;;; ---------------- Transferred officer category ----------------

(defrule OF1-transfer-distance
  "Officers transferred from further away earn more marks."
  (declare (salience 20))
  (goal (name officer) (school ?s))
  (datum (attr transfer-km) (value ?km) (cf ?c))
  =>
  (bind ?k (num ?km))
  (bind ?pts (if (>= ?k 150) then 50 else (if (>= ?k 100) then 40 else (if (>= ?k 50) then 30 else 10))))
  (assert (marks (school ?s) (category officer) (rule OF1-transfer-distance)
            (points ?pts) (max-points 50) (cf ?c)
            (text (str-cat "Transferred from about " ?k " km away")))))

(defrule OF2-distance
  "Transferred officer: distance marks, minus a deduction for each closer school."
  (declare (salience 20))
  (goal (name officer) (school ?s))
  (datum (attr closer) (school ?s) (value ?n) (cf ?c))
  =>
  (bind ?base (cfg of-distance-base)) (bind ?d (cfg of-closer-deduction))
  (assert (marks (school ?s) (category officer) (rule OF2-distance)
            (points (max 0 (- ?base (* ?d (num ?n))))) (max-points ?base) (cf ?c)
            (text (str-cat ?base " distance marks - " ?d " x " (num ?n) " closer school(s)")))))

;;; ---------------- Returned from abroad category ----------------

(defrule AB0-too-short-abroad
  "The abroad category needs at least 1 year abroad with the child."
  (declare (salience 30))
  (goal (name abroad) (school ?s))
  (datum (attr abroad-years) (value ?y&:(< (num ?y) 1)))
  =>
  (assert (category-blocked (school ?s) (category abroad) (rule AB0-too-short-abroad)
            (reason "The child must have lived abroad for at least 1 year."))))

(defrule AB1-years-abroad
  "Returned from abroad: more marks for a longer stay abroad."
  (declare (salience 20))
  (goal (name abroad) (school ?s))
  (datum (attr abroad-years) (value ?y) (cf ?c))
  =>
  (bind ?n (num ?y))
  (bind ?pts (if (>= ?n 3) then 50 else (if (>= ?n 2) then 40 else (if (>= ?n 1) then 30 else 0))))
  (assert (marks (school ?s) (category abroad) (rule AB1-years-abroad)
            (points ?pts) (max-points 50) (cf ?c)
            (text (str-cat "Lived abroad " ?n " year(s)")))))

(defrule AB2-distance
  "Returned from abroad: distance marks, minus a deduction for each closer school."
  (declare (salience 20))
  (goal (name abroad) (school ?s))
  (datum (attr closer) (school ?s) (value ?n) (cf ?c))
  =>
  (bind ?base (cfg ab-distance-base)) (bind ?d (cfg ab-closer-deduction))
  (assert (marks (school ?s) (category abroad) (rule AB2-distance)
            (points (max 0 (- ?base (* ?d (num ?n))))) (max-points ?base) (cf ?c)
            (text (str-cat ?base " distance marks - " ?d " x " (num ?n) " closer school(s)")))))
