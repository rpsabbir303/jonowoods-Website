# Yoga With Jen — CMS Setup (5 steps)

## What this gives you
A private editor at yogawithjen.life/admin where you can:
- Add and edit blog posts (with image upload)
- Add, edit, or remove poses (including the image and all fields)
- Change the best time of day on any pose or remove it
- Update homepage copy, hero image, about photo
- Change pricing numbers instantly
- Add/remove testimonials

---

## Step 1 — Update config.yml with your GitHub repo name

Open `admin/config.yml` and replace this line:

```
repo: YOUR-GITHUB-USERNAME/YOUR-REPO-NAME
```

With your actual repo, for example:

```
repo: jonathanyoga/yogawithjen-site
```

---

## Step 2 — Enable Cloudflare Pages + GitHub OAuth

Decap CMS needs to authenticate you via GitHub so only you can log in.

1. Go to github.com → Settings → Developer Settings → OAuth Apps → New OAuth App
2. Fill in:
   - Application name: Yoga With Jen CMS
   - Homepage URL: https://yogawithjen.life
   - Authorization callback URL: https://yogawithjen.life/admin/
3. Click Register. Copy the Client ID and Client Secret.
4. In your Cloudflare Pages dashboard → Settings → Environment Variables, add:
   - GITHUB_CLIENT_ID = (your client ID)
   - GITHUB_CLIENT_SECRET = (your client secret)

---

## Step 3 — Add the two admin files to your GitHub repo

Upload the entire `admin/` folder (both files) to the root of your repo:
- admin/index.html
- admin/config.yml

Commit and push. Cloudflare Pages will redeploy automatically.

---

## Step 4 — Enable Netlify Identity (free, just for auth)

Decap CMS uses Netlify Identity for the login widget even when hosted on Cloudflare.

1. Go to app.netlify.com → create a free account
2. Add your site: yogawithjen.life
3. Go to Identity → Enable Identity
4. Under Registration: set to Invite Only
5. Invite your own email address
6. You will get an email — click the link to set your password

---

## Step 5 — Test it

Go to yogawithjen.life/admin

You will see a login screen. Log in with the email you invited.
You are now inside the editor.

---

## Adding a blog post

1. Click Blog Posts → New Blog Post
2. Fill in title, category, excerpt, upload your photo
3. Write the body in the simple editor (no code needed)
4. Click Publish
5. The HTML file is created in your repo automatically and goes live within 60 seconds

## Editing a pose

1. Click Pose Library
2. Click the pose you want to change
3. Upload a new photo, edit the description, change the time of day, whatever you need
4. Click Save

---

## Note on existing pages

The CMS manages NEW content going forward. Your existing index.html, poses.html, and blog posts
are already live and working. You do not need to migrate them into the CMS.
When you add a new blog post via the CMS it will appear in your _posts/ folder.
You will need to add a link to it from blog.html manually (or ask Claude to auto-generate
the blog index from the _posts folder — takes 10 minutes to build).

