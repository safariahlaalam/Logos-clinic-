'use client';

import React from 'react';
import { AnatomicalWatermarkType } from '@/config/specialties';

interface AnatomicalWatermarkProps {
  type?: AnatomicalWatermarkType;
  accentHex?: string;
  visible?: boolean;
}

export default function AnatomicalWatermark({
  type = 'medical_grid',
  accentHex = '#236B58',
  visible = true,
}: AnatomicalWatermarkProps) {
  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none print:hidden"
    >
      {/* تدرج لوني محيطي خفيف جداً مستوحى من تصميم Vercel */}
      <div
        className="absolute -top-32 left-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full opacity-[0.06] blur-3xl transition-colors duration-700"
        style={{ backgroundColor: accentHex }}
      />

      {/* الرسم التشريحي العلمي الدقيق في زاوية مساحة العمل */}
      <div
        className="absolute bottom-6 left-6 h-[420px] w-[420px] opacity-[0.038] transition-all duration-700 dark:opacity-[0.05] sm:h-[520px] sm:w-[520px]"
        style={{ color: accentHex }}
      >
        {type === 'heart' && <AnatomicalHeartSvg />}
        {type === 'tooth' && <AnatomicalToothSvg />}
        {type === 'lungs' && <AnatomicalLungsSvg />}
        {type === 'brain' && <AnatomicalBrainSvg />}
        {type === 'stomach' && <AnatomicalStomachSvg />}
        {type === 'bone' && <AnatomicalJointSvg />}
        {type === 'eye' && <AnatomicalEyeSvg />}
        {type === 'surgery_anatomy' && <SurgicalAnatomyGridSvg />}
        {(type === 'medical_grid' || type === 'pediatrics' || type === 'obgyn') && (
          <ClinicalPrecisionGridSvg />
        )}
      </div>
    </div>
  );
}

/* 1. القلب التشريحي العلمي (Anatomical Heart & Coronary Vasculature) */
function AnatomicalHeartSvg() {
  return (
    <svg viewBox="0 0 400 400" fill="none" className="h-full w-full">
      {/* قوس الأبهر (Aortic Arch) والتفرعات الكبرى */}
      <path
        d="M175 130 C165 80, 195 45, 235 55 C265 62, 275 95, 265 135"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M192 125 C186 92, 204 68, 228 74 C246 79, 252 102, 245 128"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      {/* الشرايين المتفرعة من قوس الأبهر */}
      <path d="M195 66 L188 32 M205 62 L200 30" stroke="currentColor" strokeWidth="1.6" />
      <path d="M218 56 L216 26 M226 57 L225 26" stroke="currentColor" strokeWidth="1.5" />
      <path d="M238 60 L242 30 M246 63 L250 32" stroke="currentColor" strokeWidth="1.5" />

      {/* الوريد الأجوف العلوي (Superior Vena Cava) */}
      <path d="M138 52 L144 135 M160 52 L162 128" stroke="currentColor" strokeWidth="1.8" />

      {/* الجذع الرئوي (Pulmonary Trunk & Arteries) */}
      <path
        d="M198 158 C196 125, 222 108, 268 112 M205 134 C178 122, 145 124, 118 130"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />

      {/* الكتلة العضلية للبطينين والأذينين (Myocardium Contour) */}
      <path
        d="M142 135 C112 145, 98 182, 112 222 C126 264, 168 318, 226 346 C248 356, 268 344, 278 322 C298 278, 304 218, 282 168 C272 145, 255 134, 238 132"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* حدود الأذين الأيمن والأيسر */}
      <path
        d="M114 185 C135 192, 158 186, 174 172 M242 142 C264 148, 282 162, 286 184"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeDasharray="4 4"
      />

      {/* الشريان التاجي الأمامي النازل (LAD) وتفرعاته */}
      <path
        d="M214 166 C212 208, 216 258, 228 332"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M214 195 C235 206, 255 224, 272 246 M216 232 C236 244, 252 262, 264 282 M213 215 C192 228, 174 246, 162 268"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* الشريان التاجي الأيمن (RCA) */}
      <path
        d="M174 172 C154 202, 146 238, 156 276"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/* 2. المقطع التشريحي للسن (Anatomical Molar Cross-Section) */
function AnatomicalToothSvg() {
  return (
    <svg viewBox="0 0 400 400" fill="none" className="h-full w-full">
      {/* التاج الخارجي والمينا (Enamel Crown) */}
      <path
        d="M116 125 C112 82, 144 64, 174 78 C190 85, 210 85, 226 78 C256 64, 288 82, 284 125 C281 154, 268 174, 262 198 C256 238, 254 295, 240 338 C235 352, 224 350, 220 334 C212 296, 208 258, 200 258 C192 258, 188 296, 180 334 C176 350, 165 352, 160 338 C146 295, 144 238, 138 198 C132 174, 119 154, 116 125 Z"
        stroke="currentColor"
        strokeWidth="2.2"
      />
      {/* حدود العاج (Dentin Layer) */}
      <path
        d="M134 128 C132 98, 154 86, 178 96 C192 102, 208 102, 222 96 C246 86, 268 98, 266 128 C264 152, 252 168, 246 190"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeDasharray="4 4"
      />
      {/* الحجرة اللبية والقنوات الجذرية (Pulp Chamber & Root Canals) */}
      <path
        d="M162 146 C162 126, 182 124, 200 130 C218 124, 238 126, 238 146 C238 168, 232 232, 230 326 M162 146 C162 168, 168 232, 170 326 M178 184 C190 176, 210 176, 222 184"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* خط اللثة والعظم السنخي (Alveolar Bone Contour) */}
      <path
        d="M72 196 C105 188, 124 194, 138 198 M262 198 C276 194, 295 188, 328 196"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/* 3. الرئتان والقصبات الهوائية (Anatomical Lungs & Bronchial Tree) */
function AnatomicalLungsSvg() {
  return (
    <svg viewBox="0 0 400 400" fill="none" className="h-full w-full">
      {/* القصبة الهوائية (Trachea) */}
      <path d="M190 46 L190 156 M210 46 L210 156" stroke="currentColor" strokeWidth="2" />
      {[62, 78, 94, 110, 126, 142].map((y) => (
        <line key={y} x1="190" y1={y} x2="210" y2={y} stroke="currentColor" strokeWidth="1.2" />
      ))}
      {/* الرئة اليمنى واليسرى */}
      <path
        d="M180 112 C135 116, 94 172, 84 248 C78 292, 92 324, 126 322 C154 320, 176 306, 182 284 L182 158"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M220 112 C265 116, 306 172, 316 248 C322 292, 308 324, 274 322 C246 320, 224 306, 218 284 L218 158"
        stroke="currentColor"
        strokeWidth="2"
      />
      {/* التفرعات القصبية (Bronchi) */}
      <path
        d="M190 156 L146 196 M164 180 L132 174 M156 188 L138 236 M210 156 L254 196 M236 180 L268 174 M244 188 L262 236"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/* 4. الدماغ التشريحي (Anatomical Cerebrum & Cerebellum) */
function AnatomicalBrainSvg() {
  return (
    <svg viewBox="0 0 400 400" fill="none" className="h-full w-full">
      <path
        d="M92 214 C82 152, 128 92, 204 92 C282 92, 326 146, 318 206 C312 246, 278 264, 242 262 C214 260, 192 248, 168 252 C132 258, 98 244, 92 214 Z"
        stroke="currentColor"
        strokeWidth="2.1"
      />
      {/* المخيخ وجذع الدماغ (Cerebellum & Brainstem) */}
      <path
        d="M224 262 C232 296, 268 308, 294 288 C312 274, 314 248, 298 238"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path d="M198 254 L206 336 M220 260 L226 336" stroke="currentColor" strokeWidth="1.8" />
      {/* التلافيف القشرية (Sulci & Gyri) */}
      <path
        d="M138 142 C164 134, 186 148, 196 172 M212 126 C238 132, 256 154, 254 182 M124 188 C154 182, 178 196, 188 218 M224 196 C252 192, 278 204, 288 224"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/* 5. المعدة والاثنا عشر (Anatomical Stomach & Duodenum) */
function AnatomicalStomachSvg() {
  return (
    <svg viewBox="0 0 400 400" fill="none" className="h-full w-full">
      <path d="M188 52 L192 122 M208 52 L210 118" stroke="currentColor" strokeWidth="2" />
      <path
        d="M192 122 C152 114, 114 146, 116 198 C118 266, 168 316, 234 308 C274 302, 294 274, 292 246 C290 222, 268 216, 252 224 C232 234, 216 218, 212 184 C210 156, 210 134, 210 118"
        stroke="currentColor"
        strokeWidth="2.1"
      />
      <path
        d="M148 164 C144 214, 174 264, 224 268"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeDasharray="4 4"
      />
    </svg>
  );
}

/* 6. المفصل التشريحي (Anatomical Joint Articulation) */
function AnatomicalJointSvg() {
  return (
    <svg viewBox="0 0 400 400" fill="none" className="h-full w-full">
      <path
        d="M168 54 L172 148 C152 158, 144 182, 162 196 C178 206, 194 194, 200 188 C206 194, 222 206, 238 196 C256 182, 248 158, 228 148 L232 54"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M154 226 C174 216, 226 216, 246 226 C254 236, 246 254, 230 260 L226 348 M154 226 C146 236, 154 254, 170 260 L174 348"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path d="M156 210 C184 204, 216 204, 244 210" stroke="currentColor" strokeWidth="1.3" strokeDasharray="3 3" />
    </svg>
  );
}

/* 7. مقطع العين التشريحي (Anatomical Ocular Cross-Section) */
function AnatomicalEyeSvg() {
  return (
    <svg viewBox="0 0 400 400" fill="none" className="h-full w-full">
      <path
        d="M112 162 C92 182, 92 218, 112 238 C134 278, 182 298, 232 288 C278 278, 308 238, 308 200 C308 162, 278 122, 232 112 C182 102, 134 122, 112 162 Z"
        stroke="currentColor"
        strokeWidth="2"
      />
      <ellipse cx="136" cy="200" rx="14" ry="34" stroke="currentColor" strokeWidth="1.6" />
      <path d="M306 186 L356 182 M306 214 L356 218" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

/* 8. شبكة التخطيط الجراحي التشريحي (Surgical Anatomical Grid) */
function SurgicalAnatomyGridSvg() {
  return (
    <svg viewBox="0 0 400 400" fill="none" className="h-full w-full">
      <line x1="200" y1="36" x2="200" y2="364" stroke="currentColor" strokeWidth="1.3" strokeDasharray="6 4" />
      <line x1="56" y1="200" x2="344" y2="200" stroke="currentColor" strokeWidth="1.3" strokeDasharray="6 4" />
      <circle cx="200" cy="200" r="118" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="200" cy="200" r="68" stroke="currentColor" strokeWidth="1.1" strokeDasharray="3 3" />
      {/* القوس الضلعي والحوضي (Costal & Pelvic Landmarks) */}
      <path d="M116 144 C152 104, 248 104, 284 144" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M124 264 C162 298, 238 298, 276 264" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/* 9. شبكة الدقة الهندسية الطبية (Vercel-Style Clinical Coordinate Grid) */
function ClinicalPrecisionGridSvg() {
  return (
    <svg viewBox="0 0 400 400" fill="none" className="h-full w-full">
      <defs>
        <pattern id="logos-precision-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="currentColor" strokeWidth="0.9" />
        </pattern>
      </defs>
      <rect x="20" y="20" width="360" height="360" fill="url(#logos-precision-grid)" />
      <circle cx="200" cy="200" r="110" stroke="currentColor" strokeWidth="1.4" />
      <line x1="200" y1="50" x2="200" y2="350" stroke="currentColor" strokeWidth="1.2" />
      <line x1="50" y1="200" x2="350" y2="200" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}
