;;; =====================================================================
;;;  04 Goal premises (knowledge for backward chaining)
;;;  "To establish goal G, the engine needs attribute A, used by rule R."
;;;  The reason text is shown to the user as the WHY explanation.
;;; =====================================================================

(deffacts goal-premises
  ;; Eligibility
  (premise (goal eligibility) (attr child-dob)    (rule EL1-age)
    (reason "Rule EL1: only children of the correct age can enter Grade 1 in the admission year."))
  (premise (goal eligibility) (attr child-gender) (rule EL2-gender)
    (reason "Rule EL2: some schools admit only boys or only girls."))
  (premise (goal eligibility) (attr medium)       (rule EL3-medium)
    (reason "Rule EL3: the school must offer Grade 1 in the child's medium."))

  ;; Which categories apply?
  (premise (goal screen) (attr pp)         (rule G2-past-pupil-goal)
    (reason "Rule G2: children of past pupils can apply under the past-pupil category (26% of places)."))
  (premise (goal screen) (attr sib)        (rule G3-sibling-goal)
    (reason "Rule G3: brothers and sisters of current students can apply under the sibling category (15% of places)."))
  (premise (goal screen) (attr parent-job) (rule G4-job-goals)
    (reason "Rule G4: education staff and transferred officers have their own categories."))
  (premise (goal screen) (attr abroad)     (rule G5-abroad-goal)
    (reason "Rule G5: children returning from abroad have their own category."))

  ;; Proximity category
  (premise (goal proximity) (attr register-years) (rule P1-electoral-register)
    (reason "Rule P1 gives 7 marks for each of the last 5 years on the electoral register at your address."))
  (premise (goal proximity) (attr ownership)      (rule P2-residence-document)
    (reason "Rule P2 gives up to 10 marks for a document that proves your residence (deed or lease)."))
  (premise (goal proximity) (attr support-docs)   (rule P3-supporting-documents)
    (reason "Rule P3 gives 1 mark for each additional address document (up to 5)."))
  (premise (goal proximity) (attr closer)         (rule P4-distance)
    (reason "Rule P4 starts with 50 distance marks and deducts 5 for each government school closer to your home."))

  ;; Past-pupil category
  (premise (goal past-pupil) (attr pp-years)   (rule PP1-years-studied)
    (reason "Rule PP1 gives 3 marks for each year the parent studied at the school."))
  (premise (goal past-pupil) (attr pp-al)      (rule PP2-al-at-school)
    (reason "Rule PP2 gives 11 marks if the parent sat the A/L from the school."))
  (premise (goal past-pupil) (attr pp-achieve) (rule PP3-achievements)
    (reason "Rule PP3 gives up to 25 marks for the parent's achievements at the school."))
  (premise (goal past-pupil) (attr pp-oba)     (rule PP4-past-pupils-association)
    (reason "Rule PP4 gives 10 marks for active past pupils' association membership."))
  (premise (goal past-pupil) (attr closer)     (rule PP5-distance)
    (reason "Rule PP5 gives up to 15 distance marks, minus 3 for each closer school."))

  ;; Sibling category
  (premise (goal sibling) (attr sib-grade)      (rule SB1-sibling-years)
    (reason "Rule SB1 gives 2 marks for each year the sibling has studied at the school."))
  (premise (goal sibling) (attr register-years) (rule SB2-electoral-register)
    (reason "Rule SB2 gives 7 marks for each of the last 5 years on the electoral register."))
  (premise (goal sibling) (attr closer)         (rule SB3-distance)
    (reason "Rule SB3 gives up to 39 distance marks, minus 6 for each closer school."))

  ;; Education staff category
  (premise (goal staff) (attr staff-years)    (rule ST1-service)
    (reason "Rule ST1 gives 2 marks for each year of service (up to 30)."))
  (premise (goal staff) (attr staff-here)     (rule ST2-works-here)
    (reason "Rule ST2 gives 30 marks if the parent works at this school."))
  (premise (goal staff) (attr register-years) (rule ST3-electoral-register)
    (reason "Rule ST3 gives 4 marks for each year on the electoral register."))
  (premise (goal staff) (attr closer)         (rule ST4-distance)
    (reason "Rule ST4 gives up to 20 distance marks, minus 4 for each closer school."))

  ;; Transferred officer category
  (premise (goal officer) (attr transfer-km) (rule OF1-transfer-distance)
    (reason "Rule OF1 gives more marks the further the parent was transferred from."))
  (premise (goal officer) (attr closer)      (rule OF2-distance)
    (reason "Rule OF2 gives up to 50 distance marks, minus 10 for each closer school."))

  ;; Returned from abroad category
  (premise (goal abroad) (attr abroad-years) (rule AB1-years-abroad)
    (reason "Rule AB1: the child must have lived abroad at least 1 year; longer stays earn more marks."))
  (premise (goal abroad) (attr closer)       (rule AB2-distance)
    (reason "Rule AB2 gives up to 50 distance marks, minus 10 for each closer school."))
)
