;;; =====================================================================
;;;  Grade 1 School Admission Advisor  -  01 Fact templates & helpers
;;;  Knowledge representation: facts (deftemplates) + rules (defrules)
;;; =====================================================================

;;; ---------- Static / dynamic domain knowledge ----------

(deftemplate config "A tunable value of the admission scheme (editable by the admin)"
  (slot name) (slot value))

(deftemplate school "A school, loaded from data/schools.csv by the parser (dynamic knowledge)"
  (slot id) (slot name) (slot district) (slot gender) (multislot media)
  (slot places) (slot applicants) (slot typical-closer)
  (slot cut-proximity) (slot cut-past-pupil) (slot cut-sibling)
  (slot cut-staff) (slot cut-officer) (slot cut-abroad))

(deftemplate question "Question bank entry: how to ask for one attribute"
  (slot id) (slot scope (default global))          ; global | school
  (slot text) (slot type)                          ; date | yesno | choice | number
  (slot unknown-policy (default none))             ; none | assume | assume-data | ignore | ask-alt
  (slot assume-value (default nil))
  (slot assume-cf (default 0.6))                   ; certainty of an assumed / ignored value
  (slot alt (default nil))                         ; easier follow-up question (ask-alt)
  (slot min (default 0)) (slot max (default 100))
  (slot complexity (default 1))                    ; 1 = simple ... 3 = needs documents
  (slot priority (default 5))                      ; 10 = critical ... 1 = minor
  (slot help (default "")))

(deftemplate choice "A selectable answer for a choice question"
  (slot q) (slot value) (slot label))

(deftemplate premise "Backward-chaining knowledge: goal G needs attribute A (used by rule R)"
  (slot goal) (slot attr) (slot rule) (slot reason))

;;; ---------- Consultation (working memory) ----------

(deftemplate selected "A school the parent wants to apply to"
  (slot school) (slot preference))

(deftemplate strategy "Conflict-resolution choices for this consultation"
  (slot questions (default critical-first))        ; critical-first | simple-first | engine-order
  (slot ranking (default highest-chance)))         ; highest-chance | my-preference | least-competition | nearest-first

(deftemplate answer "A raw answer given by the user (value may be 'unknown')"
  (slot attr) (slot school (default global)) (slot value))

(deftemplate datum "A usable fact about the applicant, with its certainty"
  (slot attr) (slot school (default global)) (slot value)
  (slot cf (default 1.0))
  (slot status (default given))                    ; given | assumed | ignored | inferred
  (slot note (default "")))

(deftemplate goal "A goal the inference engine is trying to establish"
  (slot name) (slot school))

(deftemplate need "Missing information required by a goal (a question to ask)"
  (slot attr) (slot school) (slot for-school) (slot goal) (slot rule) (slot reason)
  (slot complexity) (slot priority))

(deftemplate selected-question "The question chosen by conflict resolution to ask next"
  (slot attr) (slot school) (slot for-school) (slot goal) (slot rule) (slot reason))

(deftemplate ask-first "An answer the user is correcting: ask it before anything else"
  (slot attr) (slot school (default global)))

(deftemplate conflict "Two answers that don't usually go together (consistency check)"
  (slot check)                          ; id of the confirmation question to ask
  (slot school (default global))
  (slot rule) (slot text)
  (multislot related))                  ; answer keys to ask again if the user changes them

;;; ---------- Conclusions ----------

(deftemplate ineligible "The child cannot be admitted (school = global means all schools)"
  (slot school) (slot rule) (slot reason))

(deftemplate category-blocked "A category does not apply for this school"
  (slot school) (slot category) (slot rule) (slot reason))

(deftemplate flag "A red-flag warning"
  (slot school (default global)) (slot severity) (slot rule) (slot text))

(deftemplate marks "One component of the marks for a school + category"
  (slot school) (slot category) (slot rule) (slot points) (slot max-points)
  (slot cf (default 1.0)) (slot text))

(deftemplate category-total "Total estimated marks for a school + category"
  (slot school) (slot category) (slot points) (slot confidence))

(deftemplate evidence "Bayes likelihood ratio from comparing marks with the cut-off"
  (slot school) (slot category) (slot rule) (slot lr) (slot margin) (slot text))

(deftemplate cutoff-adjust "Heuristic: expected change to last year's cut-off at a school"
  (slot school) (slot delta) (slot rule) (slot text))

(deftemplate lr-adjust "Heuristic: multiplies the likelihood of admission for a school + category"
  (slot school) (slot category) (slot factor) (slot rule) (slot text))

(deftemplate option "An admission option with its certainty"
  (slot school) (slot category) (slot marks)
  (slot cutoff) (slot raw-cutoff) (slot margin)
  (slot cat-places) (slot cat-applicants)
  (slot prior) (slot base-lr) (slot adj-factor (default 1.0)) (slot lr)
  (slot chance) (slot confidence) (slot cf))

(deftemplate best "Best category for a school"
  (slot school) (slot category) (slot cf))

(deftemplate rank-key "Key used to order the alternative solutions"
  (slot school) (slot value) (slot basis))

(deftemplate overall "MYCIN combination: certainty of getting at least one school"
  (slot cf) (multislot counted))

(deftemplate advice "A recommendation produced by forward chaining"
  (slot school (default global)) (slot priority) (slot rule) (slot text))

;;; ---------- Helper functions ----------

(deffunction cfg (?name)
  "Read a config value"
  (bind ?v nil)
  (do-for-fact ((?c config)) (eq ?c:name ?name) (bind ?v ?c:value))
  ?v)

(deffunction cutoff-of (?s ?cat)
  "Last year's cut-off mark of school ?s for category ?cat"
  (bind ?v nil)
  (do-for-fact ((?x school)) (eq ?x:id ?s)
    (bind ?v (fact-slot-value ?x (sym-cat cut- ?cat))))
  ?v)

(deffunction expected-cutoff (?s ?cat)
  "Last year's cut-off plus any heuristic adjustment (e.g. rising cut-offs at popular schools)"
  (bind ?v (cutoff-of ?s ?cat))
  (do-for-all-facts ((?a cutoff-adjust)) (eq ?a:school ?s)
    (bind ?v (+ ?v ?a:delta)))
  ?v)

(deffunction lr-factor (?s ?cat)
  "Product of the heuristic likelihood adjustments for a school + category"
  (bind ?f 1.0)
  (do-for-all-facts ((?a lr-adjust)) (and (eq ?a:school ?s) (eq ?a:category ?cat))
    (bind ?f (* ?f ?a:factor)))
  ?f)

(deffunction num (?v)
  "Numeric value, or 0 when the value was ignored / not a number"
  (if (numberp ?v) then ?v else 0))

(deffunction clamp (?v ?lo ?hi)
  (max ?lo (min ?hi ?v)))

(deffunction mycin-combine (?x ?y)
  "MYCIN parallel combination for two positive certainty factors"
  (+ ?x (* ?y (- 1 ?x))))
