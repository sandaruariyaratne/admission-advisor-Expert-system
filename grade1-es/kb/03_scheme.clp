;;; =====================================================================
;;;  03 Admission scheme (domain knowledge as editable settings)
;;;  Modelled on the structure of the Ministry of Education Grade 1
;;;  admission circular. The numbers are ILLUSTRATIVE: update them from
;;;  the official circular of the admission year. Changing knowledge here
;;;  needs no change to the inference engine (ease of updating).
;;; =====================================================================

(deffacts admission-scheme
  (config (name admission-year) (value 2027))

  ;; Share of Grade 1 places reserved for each category
  (config (name quota-proximity)   (value 0.50))
  (config (name quota-past-pupil)  (value 0.26))
  (config (name quota-sibling)     (value 0.15))
  (config (name quota-staff)       (value 0.06))
  (config (name quota-officer)     (value 0.02))
  (config (name quota-abroad)      (value 0.01))

  ;; Typical share of applicants applying under each category (for the Bayes prior)
  (config (name appshare-proximity)  (value 0.60))
  (config (name appshare-past-pupil) (value 0.22))
  (config (name appshare-sibling)    (value 0.12))
  (config (name appshare-staff)      (value 0.03))
  (config (name appshare-officer)    (value 0.02))
  (config (name appshare-abroad)     (value 0.01))

  ;; Proximity category (max 100)
  (config (name p-register-per-year) (value 7))     ; 5 years x 7 = 35
  (config (name own-parent-deed)      (value 10))
  (config (name own-registered-lease) (value 6))
  (config (name own-informal-rent)    (value 3))
  (config (name own-owned-unverified) (value 5))
  (config (name own-none)             (value 0))
  (config (name p-support-per-doc)   (value 1))     ; up to 5
  (config (name p-distance-base)     (value 50))
  (config (name p-closer-deduction)  (value 5))

  ;; Past-pupil category (max 100)
  (config (name pp-per-year)         (value 3))     ; 13 years x 3 = 39
  (config (name pp-al-points)        (value 11))
  (config (name pp-ach-none)         (value 0))
  (config (name pp-ach-school)       (value 5))
  (config (name pp-ach-zonal)        (value 10))
  (config (name pp-ach-provincial)   (value 15))
  (config (name pp-ach-national)     (value 25))
  (config (name pp-oba-points)       (value 10))
  (config (name pp-distance-base)    (value 15))
  (config (name pp-closer-deduction) (value 3))

  ;; Sibling category (max 100)
  (config (name sib-per-grade)        (value 2))    ; 13 grades x 2 = 26
  (config (name sib-register-per-year) (value 7))   ; 35
  (config (name sib-distance-base)    (value 39))
  (config (name sib-closer-deduction) (value 6))

  ;; Education staff category (max 100)
  (config (name st-per-year)          (value 2))    ; up to 30
  (config (name st-max-service)       (value 30))
  (config (name st-here-points)       (value 30))
  (config (name st-register-per-year) (value 4))    ; 20
  (config (name st-distance-base)     (value 20))
  (config (name st-closer-deduction)  (value 4))

  ;; Transferred officer category (max 100)
  (config (name of-distance-base)    (value 50))
  (config (name of-closer-deduction) (value 10))

  ;; Returned from abroad category (max 100)
  (config (name ab-distance-base)    (value 50))
  (config (name ab-closer-deduction) (value 10))

  ;; Uncertainty: Bayes likelihood ratios for "admitted" given the margin over last year's cut-off
  (config (name margin-strong)     (value 10))
  (config (name margin-borderline) (value -5))
  (config (name lr-strong)     (value 40))
  (config (name lr-above)      (value 10))
  (config (name lr-borderline) (value 1.5))
  (config (name lr-below)      (value 0.2))
  (config (name prior-cap)     (value 0.95))
  (config (name show-option-min-cf) (value 0.01))
)
