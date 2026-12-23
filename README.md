# WorkTrack

QR attendance and payroll (English / Arabic). One static page plus Firebase.

## 1. Firebase (free Spark plan is enough to start)
1. https://console.firebase.google.com > Add project.
2. Project settings > Your apps > Web app. Copy the config into `index.html` (search `PASTE_API_KEY`).
3. Authentication > Sign-in method > enable **Email/Password**.
4. Firestore Database > Create database (production mode).
5. Firestore > Rules > paste all of `firestore.rules` > Publish.

## 2. First admin
1. Open the live site and create your account. The pending screen shows your **UID**.
2. Firestore > Start collection `admins` > Document ID = your UID > add field `name` (string).
3. Reload the page.

## 3. Publish on GitHub Pages
1. Upload these files to the root of your repository.
2. Repository Settings > Pages > Deploy from a branch > `main` / `(root)`.
3. Firebase > Authentication > Settings > Authorized domains > add `YOURNAME.github.io`.

## 4. Handheld scanner
1. Plug it in by USB (or pair it). It must act as a keyboard (USB HID), US layout, with Enter after each scan. These are usual factory settings; if not, use the setup barcodes in its manual.
2. Sign in as admin, open **Kiosk Scanner**, press **Lock Kiosk Mode**.
3. Scan a badge. No camera is needed.

## Employees
Add each employee with their email, then print the badge. To see their own history they
create an account with the same email and click the verification link.
