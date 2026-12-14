/**
 * Domain word lists, added to Harper's dictionary so correct technical terms
 * are not reported as spelling errors (global-proof-lab found "intracorporeal").
 * Lists are a starting point; users add their own words in their profile.
 */

const MEDICAL = `
resect resected resection resections pedicle pedicles comparator comparators ethicist ethicists medicolegal medico-legal
generalizability generalisability thromboembolic thromboembolism multicenter multicentre perioperative intraoperative
postoperative preoperative prehabilitation laparotomy cholecystectomy prostatectomy anastomotic dexterity telesurgery
telehealth telemedicine telemonitoring teleconsultation wearable wearables mhealth eHealth biometrics radiomics genomics
proteomics pharmacovigilance comorbidity comorbidities multimorbidity
abdomen abdominal abdominoplasty ablation abscess acetabulum adenocarcinoma adenoma adhesiolysis adnexal
adrenal aetiology etiology aneurysm angiography angioplasty anastomosis anastomoses anastomotic anesthesiologist
anaesthetist antecubital antibiotic antibiotics anticoagulant anticoagulation antiemetic aorta aortic appendectomy
appendicectomy appendicitis arrhythmia arteriovenous arthroscopy arthroscopic ascites atelectasis atraumatic
bariatric biliary biopsy biopsies bipolar bronchoscopy cannula cannulas cannulation carcinoma cardiomyopathy
cardiothoracic catheter catheterization catheterisation caudal cecum caecum cholangiography cholangitis
cholecystectomy cholecystitis choledocholithiasis cholelithiasis cirrhosis colectomy colonoscopy colorectal
comorbidity comorbidities cranial craniotomy cystectomy cystoscopy diathermy diverticulitis diverticulum duodenal
duodenum dysphagia dyspnea dyspnoea echocardiography electrocautery electrosurgery electrosurgical embolism
embolization endarterectomy endometriosis endoscope endoscopic endoscopy endotracheal enterotomy epidural
epigastric esophagectomy oesophagectomy extracorporeal fascia fascial femoral fistula fundoplication fundus
gallbladder gastrectomy gastric gastroenterology gastrointestinal gastroscopy gastrostomy grasper graspers
haemostasis hemostasis haemostatic hemostatic hemicolectomy hepatectomy hepatic hernia herniorrhaphy hernioplasty
hiatal hiatus hydronephrosis hypertension hypotension hysterectomy ileostomy ileum ileus iliac incisional
inguinal insufflation insufflator interventional intracorporeal intraoperative intraoperatively intraperitoneal
intravenous intubation ischemia ischaemia ischemic ischaemic jejunum laparoscope laparoscopes laparoscopic
laparoscopically laparoscopy laparotomy laryngoscopy lithotomy lithotripsy lumbar lymphadenectomy mediastinum
mesentery mesenteric metastasis metastases metastatic minimally morbidity mortality myocardial necrosis nephrectomy
neoplasm neurosurgery neurosurgical nosocomial oncology oncological oophorectomy ophthalmology orthopaedics
orthopedics pancreatectomy pancreatic pancreaticoduodenectomy pancreatitis paracentesis parenchyma pathophysiology
pelvic percutaneous perforation pericardium perioperative peritoneal peritoneum peritonitis pneumoperitoneum
pneumothorax postoperative postoperatively preoperative prostatectomy proximal pyloric pylorus radiography
radiotherapy rectal resection retroperitoneal retroperitoneum robotic sacral sepsis septic seroma sigmoid
sigmoidectomy splenectomy splenic stapler staplers stenosis stent stoma subcostal subcutaneous suprapubic suture
sutured sutures suturing tachycardia thoracic thoracoscopy thoracoscopic thoracotomy thrombosis thyroidectomy
trocar trocars ultrasonography ultrasonic umbilical umbilicus ureter ureteral urethra urology urological
vascular vasculature venous ventral visceral viscera xiphoid
curricula curriculum psychomotor visuospatial haptic haptics proficiency
`;

const DOMAINS: Record<string, string> = { medical: MEDICAL };

export function domainWords(domains: string[] = []): string[] {
  return domains.flatMap((d) => (DOMAINS[d] ?? '').split(/\s+/).filter(Boolean))
    .flatMap((w) => [w, w.charAt(0).toUpperCase() + w.slice(1)]);
}

export const AVAILABLE_DOMAINS = Object.keys(DOMAINS);
