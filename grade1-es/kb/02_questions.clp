;;; =====================================================================
;;;  02 Question bank
;;;  How the system asks for each attribute and what to do when the
;;;  user answers "I don't know" (incomplete information):
;;;    none        - the answer is required
;;;    assume      - assume a default value (lower certainty)
;;;    assume-data - assume a value from the school data (lower certainty)
;;;    ignore      - leave the condition out (lower certainty)
;;;    ask-alt     - ask an easier related question instead
;;;  {school} is replaced by the school name in the user interface.
;;; =====================================================================

(deffacts question-bank

  ;; ---- Eligibility (critical) ----
  (question (id child-dob) (type date) (complexity 1) (priority 10)
    (text "What is the child's date of birth?")
    (help "The child must be 5 years old on 31 January of the admission year."))
  (question (id child-gender) (type choice) (complexity 1) (priority 10)
    (text "Is the child a boy or a girl?")
    (help "Some schools admit only boys or only girls."))
  (question (id medium) (type choice) (complexity 1) (priority 10)
    (text "In which medium should the child study?")
    (help "Grade 1 classes are offered in Sinhala and/or Tamil medium."))

  ;; ---- Category screening ----
  (question (id pp) (scope school) (type yesno) (complexity 1) (priority 8)
    (text "Did the child's mother or father study at {school}?"))
  (question (id sib) (scope school) (type yesno) (complexity 1) (priority 8)
    (text "Does the child have a brother or sister currently studying at {school}?"))
  (question (id parent-job) (type choice) (complexity 2) (priority 8)
    (text "Does either parent work in one of these roles?"))
  (question (id abroad) (type yesno) (complexity 1) (priority 8)
    (text "Did the family recently return after living abroad with the child?"))

  ;; ---- Residence / proximity ----
  (question (id register-years) (type number) (min 0) (max 5) (complexity 3) (priority 6)
    (unknown-policy assume) (assume-value 3) (assume-cf 0.6)
    (text "In how many of the last 5 years was a parent registered on the electoral register at your current address?")
    (help "Check the certified electoral register extracts (Grama Niladhari / election office)."))
  (question (id ownership) (type choice) (complexity 2) (priority 5)
    (unknown-policy ask-alt) (alt owns-house)
    (text "What document proves your residence at this address?"))
  (question (id owns-house) (type yesno) (complexity 1) (priority 7)
    (text "Does the house you live in belong to you or your spouse?"))
  (question (id support-docs) (type number) (min 0) (max 5) (complexity 3) (priority 4)
    (unknown-policy ignore) (assume-cf 0.8)
    (text "How many other address documents do you have (utility bills, NIC with this address, bank or insurance letters)?"))
  (question (id closer) (scope school) (type number) (min 0) (max 10) (complexity 3) (priority 6)
    (unknown-policy assume-data) (assume-cf 0.5)
    (text "How many other government schools with Grade 1 classes are closer to your home than {school}?")
    (help "Each closer school reduces the distance marks."))

  ;; ---- Past pupil ----
  (question (id pp-years) (scope school) (type number) (min 1) (max 13) (complexity 2) (priority 5)
    (unknown-policy assume) (assume-value 6) (assume-cf 0.6)
    (text "How many years did the parent study at {school}?"))
  (question (id pp-al) (scope school) (type yesno) (complexity 1) (priority 5)
    (unknown-policy ignore) (assume-cf 0.8)
    (text "Did the parent sit the G.C.E. A/L examination from {school}?"))
  (question (id pp-achieve) (scope school) (type choice) (complexity 2) (priority 4)
    (unknown-policy ignore) (assume-cf 0.8)
    (text "What was the parent's highest achievement while at {school}?"))
  (question (id pp-oba) (scope school) (type yesno) (complexity 1) (priority 4)
    (unknown-policy ignore) (assume-cf 0.8)
    (text "Is the parent an active member of the {school} past pupils' association?"))

  ;; ---- Sibling ----
  (question (id sib-grade) (scope school) (type number) (min 1) (max 13) (complexity 2) (priority 5)
    (unknown-policy assume) (assume-value 3) (assume-cf 0.6)
    (text "Which grade is the sibling currently in at {school}?"))

  ;; ---- Education staff ----
  (question (id staff-years) (type number) (min 0) (max 40) (complexity 2) (priority 5)
    (unknown-policy assume) (assume-value 5) (assume-cf 0.6)
    (text "How many years of service does the parent have as education staff?"))
  (question (id staff-here) (scope school) (type yesno) (complexity 1) (priority 5)
    (text "Does the parent work at {school}?"))

  ;; ---- Transferred officer ----
  (question (id transfer-km) (type number) (min 0) (max 500) (complexity 2) (priority 5)
    (unknown-policy assume) (assume-value 50) (assume-cf 0.5)
    (text "About how many kilometres away was the parent's previous workplace (before the transfer)?"))

  ;; ---- Returned from abroad ----
  (question (id abroad-years) (type number) (min 0) (max 20) (complexity 2) (priority 5)
    (unknown-policy assume) (assume-value 1) (assume-cf 0.5)
    (text "How many years did the child live abroad with the family?"))

  ;; ---- Consistency checks (asked only when two answers contradict each other) ----
  (question (id chk-pp-al) (scope school) (type choice) (complexity 1) (priority 10)
    (text "Two of your answers don't usually go together. Are they both correct?"))
  (question (id chk-abroad-register) (type choice) (complexity 1) (priority 10)
    (text "Two of your answers don't usually go together. Are they both correct?"))
  (question (id chk-short-transfer) (type choice) (complexity 1) (priority 10)
    (text "Two of your answers don't usually go together. Are they both correct?"))
  (question (id chk-register-no-proof) (type choice) (complexity 1) (priority 10)
    (text "Two of your answers don't usually go together. Are they both correct?"))

  ;; ---- Choice labels ----
  (choice (q chk-pp-al) (value correct) (label "Yes, both answers are correct"))
  (choice (q chk-pp-al) (value change)  (label "No, let me change them"))
  (choice (q chk-abroad-register) (value correct) (label "Yes, both answers are correct"))
  (choice (q chk-abroad-register) (value change)  (label "No, let me change them"))
  (choice (q chk-short-transfer) (value correct) (label "Yes, both answers are correct"))
  (choice (q chk-short-transfer) (value change)  (label "No, let me change them"))
  (choice (q chk-register-no-proof) (value correct) (label "Yes, both answers are correct"))
  (choice (q chk-register-no-proof) (value change)  (label "No, let me change them"))
  (choice (q child-gender) (value boy)  (label "Boy"))
  (choice (q child-gender) (value girl) (label "Girl"))
  (choice (q medium) (value sinhala) (label "Sinhala"))
  (choice (q medium) (value tamil)   (label "Tamil"))
  (choice (q parent-job) (value none)                (label "None of these"))
  (choice (q parent-job) (value school-staff)        (label "Teacher / principal / education staff in a government school"))
  (choice (q parent-job) (value transferred-officer) (label "Government officer transferred to this area on duty"))
  (choice (q ownership) (value parent-deed)       (label "Deed in a parent's name"))
  (choice (q ownership) (value registered-lease)  (label "Registered lease agreement"))
  (choice (q ownership) (value informal-rent)     (label "Informal rental (no registered lease)"))
  (choice (q ownership) (value none)              (label "No ownership or lease document"))
  (choice (q pp-achieve) (value none)       (label "None"))
  (choice (q pp-achieve) (value school)     (label "School level (prefect, colours, school prizes)"))
  (choice (q pp-achieve) (value zonal)      (label "Zonal / district level"))
  (choice (q pp-achieve) (value provincial) (label "Provincial level"))
  (choice (q pp-achieve) (value national)   (label "National / international level"))
)
