RK BLOGSPHERE - VERSION HISTORY FIX

समस्या: website_config_versions.version_number GENERATED ALWAYS AS IDENTITY है। पुराने frontend code ने version_number स्वयं insert किया था।

Fix: phase5-admin.js के saveBuilderVersion() function से manual version_number calculation और insert field हटा दी गई है। PostgreSQL अब अपने आप version number देगा।

Install: अपने GitHub repository में मौजूदा phase5-admin.js को इस patch वाली file से replace करें। बाकी files न बदलें। Commit/push करें और Netlify deploy पूरा होने दें। फिर Super Admin में जाकर Page को दोबारा Save Draft करें।

यह patch केवल frontend version snapshot insert ठीक करता है; पहले से saved page content को नहीं बदलता।
