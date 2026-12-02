;;; =====================================================================
;;;  25 Consistency checks (plausibility knowledge)
;;;  An expert notices answers that don't fit together, the way a doctor
;;;  notices symptoms that contradict each other, and checks before relying
;;;  on them. Each CK rule spots one contradiction between answers the
;;;  parent GAVE (assumed values are never questioned) and records a
;;;  'conflict'. The control rule CC1 (10_control.clp) then asks the parent
;;;  to confirm. If the parent confirms, the CKb rules decide what that
;;;  means for the reasoning; if not, the related questions are asked again.
;;; =====================================================================

;;; ---------- Spotting contradictions ----------

(defrule CK1-long-study-without-al
  "CONSISTENCY: 12 or more years at a school normally includes the A/L years."
  (declare (salience 70))
  (datum (attr pp-years) (school ?s) (status given) (value ?y&:(and (numberp ?y) (>= ?y 12))))
  (datum (attr pp-al) (school ?s) (status given) (value no))
  (school (id ?s) (name ?n))
  =>
  (assert (conflict (check chk-pp-al) (school ?s) (rule CK1-long-study-without-al)
            (text (str-cat "You said the parent studied " ?y " years at " ?n
                           " but did not sit the A/L there. Twelve or more years at a school usually includes the A/L years."))
            (related (str-cat "pp-years@" ?s) (str-cat "pp-al@" ?s)))))

(defrule CK2-abroad-but-registered-here
  "CONSISTENCY: living abroad for years while on the electoral register here every year is unusual."
  (declare (salience 70))
  (datum (attr abroad-years) (status given) (value ?a&:(and (numberp ?a) (>= ?a 2))))
  (datum (attr register-years) (status given) (value 5))
  =>
  (assert (conflict (check chk-abroad-register) (rule CK2-abroad-but-registered-here)
            (text (str-cat "You said the child lived abroad for " ?a
                           " years, but also that a parent was on the electoral register at your current address in all of the last 5 years."))
            (related "abroad-years@global" "register-years@global"))))

(defrule CK3-transfer-from-nearby
  "CONSISTENCY: the transferred-officer category is for families who moved; a transfer from very close by is unusual."
  (declare (salience 70))
  (datum (attr parent-job) (status given) (value transferred-officer))
  (datum (attr transfer-km) (status given) (value ?k&:(and (numberp ?k) (< ?k 10))))
  =>
  (assert (conflict (check chk-short-transfer) (rule CK3-transfer-from-nearby)
            (text (str-cat "You said the parent was transferred to this area on duty, but the previous workplace was only "
                           ?k " km away. This category is meant for families who had to move."))
            (related "parent-job@global" "transfer-km@global"))))

(defrule CK4-registered-but-no-address-proof
  "CONSISTENCY: years on the register at an address normally come with some document showing that address."
  (declare (salience 70))
  (datum (attr register-years) (status given) (value ?y&:(and (numberp ?y) (>= ?y 3))))
  (datum (attr ownership) (status given) (value none))
  (datum (attr support-docs) (status given) (value 0))
  =>
  (assert (conflict (check chk-register-no-proof) (rule CK4-registered-but-no-address-proof)
            (text (str-cat "You said a parent has been on the electoral register at this address for " ?y
                           " years, but that you have no deed, lease or other document showing the address."))
            (related "register-years@global" "ownership@global" "support-docs@global"))))

;;; ---------- What a confirmed contradiction means ----------

(defrule CK2b-confirmed-abroad-and-registered
  "Confirmed: boards check registration while abroad closely, so the proximity application is riskier."
  (declare (salience 30))
  (datum (attr chk-abroad-register) (value correct))
  (goal (name proximity) (school ?s))
  =>
  (assert (lr-adjust (school ?s) (category proximity) (factor 0.8) (rule CK2b-confirmed-abroad-and-registered)
            (text "You confirmed being on the register here while living abroad. Interview boards check this closely, so the proximity application is a little riskier."))))

(defrule CK2c-advice-abroad-and-registered
  "Confirmed abroad + registered here: advise bringing proof the address was kept."
  (declare (salience -70))
  (datum (attr chk-abroad-register) (value correct))
  =>
  (assert (advice (priority 7) (rule CK2c-advice-abroad-and-registered)
            (text "Bring proof that you kept this address while abroad, such as utility bills or property rates in your name for those years."))))

(defrule CK1b-advice-al-records
  "Confirmed long study without A/L: advise bringing the school leaving certificate."
  (declare (salience -70))
  (datum (attr chk-pp-al) (school ?s) (value correct))
  (school (id ?s) (name ?n))
  =>
  (assert (advice (school ?s) (priority 5) (rule CK1b-advice-al-records)
            (text (str-cat "For " ?n ": bring the parent's school leaving certificate showing the years studied, as the board may ask why the A/L was not sat there.")))))

(defrule CK3b-advice-transfer-letter
  "Confirmed short-distance transfer: advise bringing the transfer letter."
  (declare (salience -70))
  (datum (attr chk-short-transfer) (value correct))
  =>
  (assert (advice (priority 7) (rule CK3b-advice-transfer-letter)
            (text "Bring the official transfer letter showing the previous workplace. A short-distance transfer may not be accepted for the transferred-officer category."))))

(defrule CK4b-advice-find-address-proof
  "Confirmed registration without address proof: advise collecting address documents."
  (declare (salience -70))
  (datum (attr chk-register-no-proof) (value correct))
  =>
  (assert (advice (priority 8) (rule CK4b-advice-find-address-proof)
            (text "Registration alone is rarely enough. Collect any document showing your address, such as utility bills, a Grama Niladhari certificate or bank letters."))))
