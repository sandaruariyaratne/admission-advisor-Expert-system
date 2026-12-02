;;; =====================================================================
;;;  40 Uncertainty handling
;;;    * MYCIN: the confidence of a conclusion is the MINIMUM certainty
;;;      of the facts it used (AND rule); CF = chance x confidence
;;;      (propagation); "at least one school" uses MYCIN's parallel
;;;      combination  CF = CF1 + CF2 (1 - CF1).
;;;    * Bayes' theorem (odds form): posterior odds = prior odds x LR,
;;;      where the prior comes from local competition data
;;;      (places / applicants) and the likelihood ratio (LR) from how far
;;;      the estimated marks are from last year's cut-off.
;;; =====================================================================

(defrule CT1-category-total
  "When every premise of a category is known, add up its marks; confidence = lowest certainty used (MYCIN AND)."
  (declare (salience -10))
  (goal (name ?c&~eligibility&~screen) (school ?s))
  (not (ineligible (school global)))
  (not (ineligible (school ?s)))
  (not (category-blocked (school ?s) (category ?c)))
  (not (category-total (school ?s) (category ?c)))
  (not (and (premise (goal ?c) (attr ?a))
            (question (id ?a) (scope global))
            (not (datum (attr ?a) (school global)))))
  (not (and (premise (goal ?c) (attr ?a))
            (question (id ?a) (scope school))
            (not (datum (attr ?a) (school ?s)))))
  =>
  (bind ?t 0) (bind ?conf 1.0)
  (do-for-all-facts ((?m marks)) (and (eq ?m:school ?s) (eq ?m:category ?c))
    (bind ?t (+ ?t ?m:points))
    (bind ?conf (min ?conf ?m:cf)))
  (assert (category-total (school ?s) (category ?c) (points ?t) (confidence ?conf))))

;;; ---------- Evidence: compare marks with the expected cut-off ----------
;;; expected cut-off = last year's cut-off + heuristic adjustments (35_heuristics.clp)

(defrule CT2-margin-strong
  "Marks are well above the expected cut-off -> strong evidence of admission."
  (declare (salience -20))
  (category-total (school ?s) (category ?c) (points ?p))
  (not (evidence (school ?s) (category ?c)))
  (test (>= (- ?p (expected-cutoff ?s ?c)) (cfg margin-strong)))
  =>
  (bind ?m (- ?p (expected-cutoff ?s ?c)))
  (assert (evidence (school ?s) (category ?c) (rule CT2-margin-strong) (lr (cfg lr-strong)) (margin ?m)
            (text (str-cat "Estimated marks are " ?m " above the expected cut-off (strong).")))))

(defrule CT3-margin-above
  "Marks are just above the expected cut-off -> moderate evidence."
  (declare (salience -20))
  (category-total (school ?s) (category ?c) (points ?p))
  (not (evidence (school ?s) (category ?c)))
  (test (and (>= (- ?p (expected-cutoff ?s ?c)) 0)
             (< (- ?p (expected-cutoff ?s ?c)) (cfg margin-strong))))
  =>
  (bind ?m (- ?p (expected-cutoff ?s ?c)))
  (assert (evidence (school ?s) (category ?c) (rule CT3-margin-above) (lr (cfg lr-above)) (margin ?m)
            (text (str-cat "Estimated marks are " ?m " above the expected cut-off (cut-offs change each year).")))))

(defrule CT4-margin-borderline
  "Marks are slightly below the expected cut-off -> weak evidence (cut-offs move)."
  (declare (salience -20))
  (category-total (school ?s) (category ?c) (points ?p))
  (not (evidence (school ?s) (category ?c)))
  (test (and (< (- ?p (expected-cutoff ?s ?c)) 0)
             (>= (- ?p (expected-cutoff ?s ?c)) (cfg margin-borderline))))
  =>
  (bind ?m (- ?p (expected-cutoff ?s ?c)))
  (assert (evidence (school ?s) (category ?c) (rule CT4-margin-borderline) (lr (cfg lr-borderline)) (margin ?m)
            (text (str-cat "Estimated marks are " (abs ?m) " below the expected cut-off (borderline).")))))

(defrule CT5-margin-below
  "Marks are well below the expected cut-off -> evidence against admission."
  (declare (salience -20))
  (category-total (school ?s) (category ?c) (points ?p))
  (not (evidence (school ?s) (category ?c)))
  (test (< (- ?p (expected-cutoff ?s ?c)) (cfg margin-borderline)))
  =>
  (bind ?m (- ?p (expected-cutoff ?s ?c)))
  (assert (evidence (school ?s) (category ?c) (rule CT5-margin-below) (lr (cfg lr-below)) (margin ?m)
            (text (str-cat "Estimated marks are " (abs ?m) " below the expected cut-off (unlikely).")))))

;;; ---------- Bayes + MYCIN ----------

(defrule CT6-bayes-chance
  "Bayes (odds form): posterior odds = prior odds x LR x heuristic factors. CF = chance x confidence (MYCIN propagation)."
  (declare (salience -30))
  (category-total (school ?s) (category ?c) (points ?p) (confidence ?conf))
  (evidence (school ?s) (category ?c) (lr ?base-lr) (margin ?m))
  (school (id ?s) (places ?pl) (applicants ?ap))
  (not (option (school ?s) (category ?c)))
  =>
  (bind ?cat-places (* ?pl (cfg (sym-cat quota- ?c))))
  (bind ?cat-apps (max 1 (* ?ap (cfg (sym-cat appshare- ?c)))))
  (bind ?prior (min (cfg prior-cap) (/ ?cat-places ?cat-apps)))
  (bind ?factor (lr-factor ?s ?c))
  (bind ?lr (* ?base-lr ?factor))
  (bind ?odds (* (/ ?prior (- 1 ?prior)) ?lr))
  (bind ?chance (/ ?odds (+ 1 ?odds)))
  (assert (option (school ?s) (category ?c) (marks ?p)
            (cutoff (expected-cutoff ?s ?c)) (raw-cutoff (cutoff-of ?s ?c)) (margin ?m)
            (cat-places ?cat-places) (cat-applicants ?cat-apps) (prior ?prior)
            (base-lr ?base-lr) (adj-factor ?factor) (lr ?lr)
            (chance ?chance) (confidence ?conf) (cf (* ?chance ?conf)))))

(defrule CT7-best-category
  "Alternative solutions: for each school keep the category with the highest certainty."
  (declare (salience -40))
  (option (school ?s) (category ?c) (cf ?x))
  (not (option (school ?s) (cf ?y&:(> ?y ?x))))
  (not (best (school ?s)))
  =>
  (assert (best (school ?s) (category ?c) (cf ?x))))

;;; ---------- MYCIN parallel combination over all schools ----------

(defrule OV1-start
  "Start the combined certainty of getting at least one school at 0."
  (declare (salience -60))
  (not (overall))
  =>
  (assert (overall (cf 0.0))))

(defrule OV2-combine
  "Chance of at least one school: CF = CF1 + CF2 (1 - CF1)."
  (declare (salience -61))
  ?o <- (overall (cf ?x) (counted $?done))
  (best (school ?s&:(not (member$ ?s ?done))) (cf ?y))
  =>
  (modify ?o (cf (mycin-combine ?x ?y)) (counted ?done ?s)))
