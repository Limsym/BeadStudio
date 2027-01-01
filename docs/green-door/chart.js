// Older bookmarks now open the same work in the studio.
const link=document.getElementById('blueprint')
if(/^#[A-Z][0-9]{1,2}$/.test(location.hash))link.href+=location.hash
location.replace(link.href)
