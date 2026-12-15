# RK BlogSphere — Advanced Website Maintenance (Card 15)

यह अपडेट मौजूदा वेबसाइट में additive है। पुराने Admin Cards, Useful Website Links (Card 11), Social Media Links (Card 14), लेख, यूज़र, मीडिया और मौजूदा settings को हटाता या reset नहीं करता।

## शामिल सुविधाएँ
- Maintenance Mode ON/OFF और Planned Maintenance / Emergency Notice मोड।
- Custom public heading और message।
- वैकल्पिक start/end schedule (visitor device clock के आधार पर)।
- Super Admin के लिए bypass।
- Supabase `site_settings` connection health check।
- Site settings JSON backup export और उसी format का restore। Restore matching setting keys को update करता है; दूसरे records delete नहीं करता।

## लगाने का तरीका
1. इस ZIP के सभी files को अपने GitHub repository में upload/replace करें (मौजूदा repository को delete न करें)।
2. Netlify को सामान्य build/deploy पूरा करने दें।
3. Super Admin → Website Settings → Card 15 · Maintenance खोलें।
4. Message और mode सेट करके Save Maintenance Settings दबाएँ।
5. पहले OFF रखकर test करें; फिर जरूरत होने पर ON करें।

## जरूरी सुरक्षा सीमा
यह feature सार्वजनिक website pages पर maintenance overlay दिखाता है और verified Super Admin session को bypass देता है। यह Supabase APIs, direct database URLs, storage files या अन्य backend endpoints को बंद नहीं करता। इसलिए इसे पूर्ण server-side access lockdown न समझें। Database-wide backup/restore भी इसमें शामिल नहीं है; Export/Restore केवल `site_settings` key/value settings का backup है।

कोई destructive SQL migration आवश्यक नहीं है। Feature मौजूदा `site_settings` table में `maintenance_config` key उपयोग करता है।


## नया Dedicated Admin Section
अब Advanced Website Maintenance, Super Admin sidebar में अलग **🛠️ Website Maintenance** section के रूप में उपलब्ध है। इसे Website Settings के Flash Cards में नहीं रखा गया है। मौजूदा settings और अन्य cards को हटाया नहीं गया।
