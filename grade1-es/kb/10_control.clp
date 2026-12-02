;;; =====================================================================
;;;  10 Problem-solving (control) knowledge  -  DOMAIN INDEPENDENT
;;;  These rules do not mention schools. They would work for any
;;;  advisory ES that has a question bank and goal premises:
;;;    * turning answers into facts
;;;    * handling incomplete information (ask / assume / ignore)
;;;    * backward chaining: goal -> missing premise -> question
;;;    * conflict resolution among candidate questions
;;; =====================================================================

;;; ---------- Answers -> facts ----------

(defrule MI1-given-answer
  "A known answer becomes a fact with full certainty."
  (declare (salience 100))
  (answer (attr ?a) (school ?k) (value ?v&~unknown))
  (not (datum (attr ?a) (school ?k)))
  =>
  (assert (datum (attr ?a) (school ?k) (value ?v) (cf 1.0) (status given))))

;;; ---------- Incomplete information ----------

(defrule MI2-assume-default
  "Don't know -> ASSUME the default value, with lower certainty."
  (declare (salience 100))
  (answer (attr ?a) (school ?k) (value unknown))
  (question (id ?a) (unknown-policy assume) (assume-value ?d) (assume-cf ?c))
  (not (datum (attr ?a) (school ?k)))
  =>
  (assert (datum (attr ?a) (school ?k) (value ?d) (cf ?c) (status assumed)
            (note (str-cat "You did not know this, so I assumed " ?d ".")))))

(defrule MI3-assume-from-data
  "Don't know -> ASSUME the typical value for this school's area (from the school data)."
  (declare (salience 100))
  (answer (attr ?a) (school ?s) (value unknown))
  (question (id ?a) (unknown-policy assume-data) (assume-cf ?c))
  (school (id ?s) (typical-closer ?t))
  (not (datum (attr ?a) (school ?s)))
  =>
  (assert (datum (attr ?a) (school ?s) (value ?t) (cf ?c) (status assumed)
            (note (str-cat "You did not know this, so I assumed the typical value for this school's area (" ?t ").")))))

(defrule MI4-ignore
  "Don't know -> IGNORE the condition (it earns no marks), with lower certainty."
  (declare (salience 100))
  (answer (attr ?a) (school ?k) (value unknown))
  (question (id ?a) (unknown-policy ignore) (assume-cf ?c))
  (not (datum (attr ?a) (school ?k)))
  =>
  (assert (datum (attr ?a) (school ?k) (value ignored) (cf ?c) (status ignored)
            (note "You did not know this, so it was ignored (no marks counted)."))))

(defrule MI5-ask-alternative
  "Don't know -> ASK an easier related question instead."
  (declare (salience 100))
  (answer (attr ?a) (school ?k) (value unknown))
  (question (id ?a) (unknown-policy ask-alt) (alt ?alt))
  (question (id ?alt) (complexity ?c) (priority ?p))
  (not (datum (attr ?a) (school ?k)))
  (not (datum (attr ?alt) (school ?k)))
  (not (answer (attr ?alt) (school ?k)))
  (not (need (attr ?alt) (school ?k)))
  =>
  (assert (need (attr ?alt) (school ?k) (for-school ?k) (goal missing-information)
            (rule MI5-ask-alternative) (complexity ?c) (priority ?p)
            (reason (str-cat "Rule MI5: you did not know the answer to '" ?a
                             "', so I am asking an easier related question instead.")))))

;;; ---------- Backward chaining: goal -> premise -> question ----------

(defrule BC1-seek-global-premise
  "To prove a goal, find a premise whose (global) attribute is unknown and plan to ask for it."
  (goal (name ?g) (school ?s))
  (not (ineligible (school global)))
  (not (ineligible (school ?s)))
  (premise (goal ?g) (attr ?a) (rule ?r) (reason ?why))
  (question (id ?a) (scope global) (complexity ?c) (priority ?p))
  (not (datum (attr ?a) (school global)))
  (not (answer (attr ?a) (school global)))
  (not (need (attr ?a) (school global)))
  =>
  (assert (need (attr ?a) (school global) (for-school ?s) (goal ?g) (rule ?r)
            (reason ?why) (complexity ?c) (priority ?p))))

(defrule BC2-seek-school-premise
  "To prove a goal for a school, find a premise whose school-specific attribute is unknown."
  (goal (name ?g) (school ?s))
  (not (ineligible (school global)))
  (not (ineligible (school ?s)))
  (premise (goal ?g) (attr ?a) (rule ?r) (reason ?why))
  (question (id ?a) (scope school) (complexity ?c) (priority ?p))
  (not (datum (attr ?a) (school ?s)))
  (not (answer (attr ?a) (school ?s)))
  (not (need (attr ?a) (school ?s)))
  =>
  (assert (need (attr ?a) (school ?s) (for-school ?s) (goal ?g) (rule ?r)
            (reason ?why) (complexity ?c) (priority ?p))))

;;; ---------- Consistency: double-check answers that contradict each other ----------

(defrule CC1-ask-to-confirm-contradiction
  "When a rule finds two answers that contradict each other, ask the user to confirm them before relying on them."
  (declare (salience 65))
  (conflict (check ?q) (school ?k) (rule ?r))
  (question (id ?q) (complexity ?c) (priority ?p))
  (not (answer (attr ?q) (school ?k)))
  (not (need (attr ?q) (school ?k)))
  =>
  (assert (need (attr ?q) (school ?k) (for-school ?k) (goal consistency) (rule ?r)
            (complexity ?c) (priority ?p)
            (reason "Two of your answers contradict each other. I double-check answers like this before relying on them, as an interview board would."))))

;;; ---------- Conflict resolution among candidate questions ----------

(defrule QS0-contradictions-first
  "Whatever the question strategy, settle a contradiction before asking anything new."
  (declare (salience -99))
  (not (selected-question))
  (need (attr ?a) (school ?k) (for-school ?f) (goal consistency) (rule ?r) (reason ?why))
  =>
  (assert (selected-question (attr ?a) (school ?k) (for-school ?f) (goal consistency) (rule ?r) (reason ?why))))

(defrule QS0b-corrections-first
  "When the user chose to change contradicting answers, ask those questions again straight away."
  (declare (salience -99))
  (not (selected-question))
  (ask-first (attr ?a) (school ?k))
  (need (attr ?a) (school ?k) (for-school ?f) (goal ?g) (rule ?r) (reason ?why))
  =>
  (assert (selected-question (attr ?a) (school ?k) (for-school ?f) (goal ?g) (rule ?r) (reason ?why))))

(defrule QS1-critical-first
  "Ask the most critical question first (ties: the simplest)."
  (declare (salience -100))
  (strategy (questions critical-first))
  (not (selected-question))
  (need (attr ?a) (school ?k) (for-school ?f) (goal ?g) (rule ?r) (reason ?why)
        (complexity ?c) (priority ?p))
  (not (need (priority ?p2&:(> ?p2 ?p))))
  (not (need (priority ?p) (complexity ?c2&:(< ?c2 ?c))))
  =>
  (assert (selected-question (attr ?a) (school ?k) (for-school ?f) (goal ?g) (rule ?r) (reason ?why))))

(defrule QS2-simple-first
  "Ask the simplest question first (ties: the most critical)."
  (declare (salience -100))
  (strategy (questions simple-first))
  (not (selected-question))
  (need (attr ?a) (school ?k) (for-school ?f) (goal ?g) (rule ?r) (reason ?why)
        (complexity ?c) (priority ?p))
  (not (need (complexity ?c2&:(< ?c2 ?c))))
  (not (need (complexity ?c) (priority ?p2&:(> ?p2 ?p))))
  =>
  (assert (selected-question (attr ?a) (school ?k) (for-school ?f) (goal ?g) (rule ?r) (reason ?why))))

(defrule QS3-engine-order
  "Let the CLIPS agenda strategy (depth, breadth, ...) decide which question comes first."
  (declare (salience -100))
  (strategy (questions engine-order))
  (not (selected-question))
  (need (attr ?a) (school ?k) (for-school ?f) (goal ?g) (rule ?r) (reason ?why))
  =>
  (assert (selected-question (attr ?a) (school ?k) (for-school ?f) (goal ?g) (rule ?r) (reason ?why))))
