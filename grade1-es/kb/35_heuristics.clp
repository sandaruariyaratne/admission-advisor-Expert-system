;;; =====================================================================
;;;  35 Expert heuristics (rules of thumb)
;;;  "ES uses heuristics and experience over theories." The rule-book
;;;  marks (30_category_marks.clp) say what the circular awards; these
;;;  rules add what an experienced principal or interview-board member
;;;  knows from experience.
;;;
;;;  CANDIDATES: written from general knowledge of the admission process.
;;;  Confirm or adjust each one in the knowledge-acquisition interview
;;;  (see docs/heuristics.md), then update the settings below.
;;;  Two kinds of effect:
;;;    cutoff-adjust - changes the cut-off the marks are compared with
;;;    lr-adjust     - multiplies the Bayes likelihood of admission
;;; =====================================================================

(deffacts heuristic-settings
  (config (name h1-popular-ratio)      (value 8))    ; applicants per place that makes a school "very popular"
  (config (name h1-cutoff-rise)        (value 2))    ; marks the cut-off is expected to rise
  (config (name h2-weak-address-factor) (value 0.7))
  (config (name h3-short-register-years) (value 2))
  (config (name h3-short-register-factor) (value 0.6))
  (config (name h4-strong-pp-years)    (value 10))
  (config (name h4-strong-pp-factor)   (value 1.3))
  (config (name h5-safe-cf)            (value 0.7))
  (config (name h6-unlikely-cf)        (value 0.2))
  (config (name h6-realistic-cf)       (value 0.5))
)

;;; ---------- Heuristics that change the reasoning ----------

(defrule H1-popular-school-cutoff-rises
  "HEURISTIC: at very popular schools the cut-off usually rises each year, so plan for a higher cut-off than last year's."
  (declare (salience 50))
  (selected (school ?s))
  (school (id ?s) (name ?n) (places ?pl)
          (applicants ?ap&:(>= (/ ?ap (max 1 ?pl)) (cfg h1-popular-ratio))))
  =>
  (bind ?d (cfg h1-cutoff-rise))
  (assert (cutoff-adjust (school ?s) (delta ?d) (rule H1-popular-school-cutoff-rises)
            (text (str-cat ?n " is very popular (about " (round (/ ?ap ?pl))
                           " applicants per place). Cut-offs at such schools usually rise, so I expect it to be "
                           ?d " marks higher than last year.")))))

(defrule H2-weak-address-proof
  "HEURISTIC: proximity applications on rented or unproven addresses are checked closely at the field inspection and are often rejected."
  (declare (salience 30))
  (goal (name proximity) (school ?s))
  (datum (attr ownership) (value informal-rent|none|owned-unverified))
  =>
  (assert (lr-adjust (school ?s) (category proximity) (factor (cfg h2-weak-address-factor))
            (rule H2-weak-address-proof)
            (text "Addresses without a deed or registered lease are inspected closely and are often rejected, so this application is riskier."))))

(defrule H3-short-time-on-register
  "HEURISTIC: a very short time on the electoral register at the address looks like a move made for admission, and boards check it carefully."
  (declare (salience 30))
  (goal (name proximity) (school ?s))
  (datum (attr register-years) (status given)
         (value ?y&:(and (numberp ?y) (<= ?y (cfg h3-short-register-years)))))
  =>
  (assert (lr-adjust (school ?s) (category proximity) (factor (cfg h3-short-register-factor))
            (rule H3-short-time-on-register)
            (text (str-cat "Only " ?y " year(s) on the register at this address. Boards often suspect a move made for admission and check it carefully.")))))

(defrule H4-strong-past-pupil-record
  "HEURISTIC: interview boards favour parents with a long, active connection to the school (10+ years, sat the A/L there, active in the association)."
  (declare (salience 30))
  (goal (name past-pupil) (school ?s))
  (datum (attr pp-years) (school ?s) (value ?y&:(and (numberp ?y) (>= ?y (cfg h4-strong-pp-years)))))
  (datum (attr pp-al) (school ?s) (value yes))
  (datum (attr pp-oba) (school ?s) (value yes))
  =>
  (assert (lr-adjust (school ?s) (category past-pupil) (factor (cfg h4-strong-pp-factor))
            (rule H4-strong-past-pupil-record)
            (text "A long, active connection with the school (10+ years, A/L there, active in the association) is usually viewed favourably at the interview."))))

;;; ---------- Heuristic advice ----------

(defrule H5-include-a-safe-school
  "HEURISTIC: families who succeed usually apply to at least one school where they are clearly above the cut-off."
  (declare (salience -70))
  (exists (best))
  (not (best (cf ?x&:(>= ?x (cfg h5-safe-cf)))))
  =>
  (assert (advice (priority 9) (rule H5-include-a-safe-school)
            (text (str-cat "None of your schools is a safe choice (" (round (* 100 (cfg h5-safe-cf)))
                           "% certainty or more). Families who succeed usually also apply to one school where they are clearly above the cut-off.")))))

(defrule H6-unlikely-first-choice
  "HEURISTIC: don't rely on a first choice that is very unlikely when another school is realistic."
  (declare (salience -70))
  (selected (school ?s1) (preference 1))
  (best (school ?s1) (cf ?a&:(< ?a (cfg h6-unlikely-cf))))
  (best (school ?s2&~?s1) (cf ?b&:(>= ?b (cfg h6-realistic-cf))))
  (school (id ?s1) (name ?n1))
  (school (id ?s2) (name ?n2))
  (not (advice (rule H6-unlikely-first-choice)))
  =>
  (assert (advice (priority 9) (rule H6-unlikely-first-choice)
            (text (str-cat "Your first choice, " ?n1 ", looks unlikely (certainty " (round (* 100 ?a))
                           "%). Don't rely on it: prepare the application for " ?n2
                           " just as carefully, as it is your realistic option.")))))
