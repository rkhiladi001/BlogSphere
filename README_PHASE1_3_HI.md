# RK BlogSphere – Phase 1.3 Supabase Security Audit

## उद्देश्य
यह चरण मौजूदा Supabase प्रोजेक्ट की सुरक्षा सेटिंग्स का केवल निरीक्षण करता है।

## चलाने का तरीका
1. Supabase Dashboard खोलें और अपना मौजूदा RK BlogSphere project चुनें।
2. बाईं ओर SQL Editor खोलें।
3. `PHASE1_3_SUPABASE_READONLY_AUDIT.sql` की पूरी सामग्री कॉपी करके SQL Editor में पेस्ट करें।
4. Run दबाएँ।
5. हर query का result अलग-अलग tabs में मिलेगा। सभी results के screenshots या CSV export यहाँ भेजें।

## सुरक्षा सावधानी
- यह SQL केवल SELECT queries चलाता है; कोई table, policy, user, bucket या data modify नहीं करता।
- `service_role` key, database password, access token या अन्य secret यहाँ साझा न करें।
- Results में policy definitions और function permissions हो सकते हैं; भेजने से पहले email, user IDs या अन्य निजी जानकारी छिपा दें।

## आगे क्या होगा
Results देखकर RLS gaps, overly broad grants, public storage exposure और risky SECURITY DEFINER functions की समीक्षा की जाएगी। उसके बाद ही अलग से बदलाव सुझाए जाएँगे। इस चरण में कोई live security status प्रमाणित नहीं होता।
