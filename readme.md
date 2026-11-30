
# 🎓 Academic Management Portal

A full-stack application for managing academic workflows, featuring separate frontend and backend architectures.

---
## 🛠️ Tech Stack

* **Frontend:** React JS 
* **Backend:** NestJS Framework
* **Database:** SQLite
* **Package Manager:** `npm`



---
## Database Connection

The database for this project is provided in `pjDB.db` \
The backend is directly connecting to this db file for performing different kinds of DB operations.\
\
For easy manipulation of data, you can download [DB Browser for SQLite] (https://sqlitebrowser.org/dl/) for connecting to the DB.\
If you want to create the same DB from scratch, please refer to `create.sql`, insertion statement can be found in `demoAccount.sql` , `insertCourses.sql`, and `insertQualifications.sql` , statments for creating Triggers can be found on `capitalizeStatusTrigger.sql` and `cgpaAutoUpdateTrigger.sql`

## 🗄️ Backup and Restore

The whole database is a single file, so a mistaken delete has no undo. The application therefore snapshots itself and lets staff restore from the UI.

- One snapshot is taken every time the server starts, and one more every day at `02:00` while the server is running.
- Snapshots are written with `VACUUM INTO`, which asks SQLite for a consistent copy, instead of copying the file while it is being written.
- Every snapshot is checked with `integrity_check` and `foreign_key_check`; one that fails is deleted and never shown as usable.
- Staff can also take a snapshot on demand, download it, delete it, or restore from it at **Backup & Restore** in the account menu.
- Restoring first saves the current database as a `pre-restore` snapshot, then replaces every table inside one transaction. If the result fails its integrity check, the pre-restore snapshot is put back automatically.
- Old snapshots are pruned per kind: 7 scheduled, 20 manual, 5 startup and 5 pre-restore. Files live in `backups/` and are not committed.

Restoring requires typing `RESTORE`, because it replaces all data. Optional environment variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `BACKUP_DIR` | `backups/` next to the database | Where snapshots are written |
| `BACKUP_DAILY_AT` | `02:00` | Local time of the daily snapshot |
| `BACKUP_AUTO` | `true` | Set to `false` to disable the daily job |

## 📋 Prerequisites

Ensure you have the correct Node.js version installed before running the project.

- **Required Node.js Version:** `v20.20.0`
- [Download Node.js v20.20.0](https://nodejs.org/en/blog/release/v20.20.0)

### Verify Node Version

```bash
node --version
# Output should be: v20.20.0

```

> ⚠️ **Note:** If your version is not `v20.20.0`, please uninstall your current Node.js version and install the required version linked above.

---

## 🚀 How to run

Follow the instructions below to set up and run both the frontend and backend applications in development mode.

### 💻 Frontend Setup

```bash
# Navigate to the frontend directory
cd frontend

# Install dependencies
npm i

# Start the development server
npm run dev

```

---

### ⚙️ Backend Setup

```bash
# Navigate to the backend directory
cd backend

# Install dependencies
npm i

# Start the development server
npm run start:dev

```

---
## 👥 Demo Accounts

You can log in to the application using the following test credentials:

### Student Account
* **Username:** `tmchan`
* **Password:** `tmchan123!`

### Staff Account
* **Username:** `alexwong`
* **Password:** `alexwong123!`

