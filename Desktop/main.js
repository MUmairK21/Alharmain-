const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const http = require("http");
const { spawn, execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  let mainWindow = null;
  let backendProcess = null;
  let frontendServer = null;
  let isQuitting = false;
  let isRestartingBackend = false;

  const BACKEND_PORT = 8000;
  const FRONTEND_PORT = 4173;

  // Django make_password() hash of the registration code.
  // Never put the plain registration code here.
  const REGISTRATION_CODE_HASH =
    "pbkdf2_sha256$1500000$0lOuRMqASECg4FiZq86X36$LxOKW71QKybGRaRsoGGoVUBvqbtwi4z6nmuRcJ4AJ1Y=";

  // Backend location
  const backendDirectory = app.isPackaged
    ? path.join(process.resourcesPath, "backend")
    : path.join(__dirname, "..", "backend", "dist", "AlHarmainBackend");

  // Frontend location
  // Development: Alharmain/frontend/dist
  // Packaged: resources/frontend_dist
  const frontendDirectory = app.isPackaged
    ? path.join(process.resourcesPath, "frontend_dist")
    : path.join(__dirname, "..", "frontend", "dist");

  const backendExecutable = path.join(
    backendDirectory,
    "AlHarmainBackend.exe"
  );

  // Customer data is stored outside the installation directory.
  const dataDirectory = path.join(
    process.env.LOCALAPPDATA ||
      path.join(app.getPath("home"), "AppData", "Local"),
    "AlHarmainKhushboMahal"
  );

  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  function runPowerShell(script, extraEnv = {}) {
    return execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        script,
      ],
      {
        windowsHide: true,
        maxBuffer: 10 * 1024 * 1024,
        env: { ...process.env, ...extraEnv },
      }
    );
  }

  function startBackend() {
    return new Promise((resolve, reject) => {
      if (!fs.existsSync(backendExecutable)) {
        reject(
          new Error(`Backend executable not found:\n${backendExecutable}`)
        );
        return;
      }

      fs.mkdirSync(dataDirectory, { recursive: true });

      backendProcess = spawn(backendExecutable, [], {
        cwd: backendDirectory,
        windowsHide: true,
        stdio: "ignore",
        env: {
          ...process.env,
          ALHARMAIN_DESKTOP: "1",
          ALHARMAIN_DATA_DIR: dataDirectory,
          ALHARMAIN_REGISTRATION_CODE_HASH:
            REGISTRATION_CODE_HASH ===
            "PASTE_DJANGO_REGISTRATION_CODE_HASH_HERE"
              ? ""
              : REGISTRATION_CODE_HASH,
        },
      });

      let startupError = null;
      let settled = false;
      const thisProcess = backendProcess;

      thisProcess.once("error", (error) => {
        startupError = error;

        if (!settled) {
          settled = true;
          reject(error);
        }
      });

      thisProcess.once("exit", (code) => {
        if (backendProcess === thisProcess) {
          backendProcess = null;
        }

        if (!settled) {
          settled = true;
          reject(
            new Error(
              `Backend exited before becoming ready. Exit code: ${code}`
            )
          );
        } else if (!isQuitting && !isRestartingBackend) {
          dialog.showErrorBox(
            "Backend stopped",
            "The Al-Harmain backend unexpectedly stopped. Please restart the application."
          );

          app.quit();
        }
      });

      const startedAt = Date.now();
      const timeout = 90000;

      async function checkBackend() {
        if (settled) return;

        if (startupError) {
          settled = true;
          reject(startupError);
          return;
        }

        if (thisProcess.exitCode !== null) {
          settled = true;
          reject(new Error("Backend stopped during startup."));
          return;
        }

        try {
          const response = await fetch(
            `http://127.0.0.1:${BACKEND_PORT}/api/auth/users/`,
            { signal: AbortSignal.timeout(3000) }
          );

          if (response.ok) {
            settled = true;
            resolve();
            return;
          }
        } catch {
          // Backend is not ready yet. Retry below.
        }

        if (Date.now() - startedAt >= timeout) {
          settled = true;
          reject(
            new Error("Backend did not become ready within 90 seconds.")
          );
          return;
        }

        setTimeout(checkBackend, 500);
      }

      checkBackend();
    });
  }

  async function stopBackend() {
    const processToStop = backendProcess;

    if (!processToStop || processToStop.exitCode !== null) {
      backendProcess = null;
      return;
    }

    isRestartingBackend = true;

    await new Promise((resolve) => {
      let finished = false;
      let timer;

      const finish = () => {
        if (finished) return;

        finished = true;
        clearTimeout(timer);

        if (backendProcess === processToStop) {
          backendProcess = null;
        }

        resolve();
      };

      processToStop.once("exit", finish);

      timer = setTimeout(finish, 10000);

      processToStop.kill();
    });
  }

  async function restartBackend() {
    try {
      await stopBackend();
      await startBackend();
    } finally {
      isRestartingBackend = false;
    }
  }

  function startFrontendServer() {
    return new Promise((resolve, reject) => {
      const indexPath = path.join(frontendDirectory, "index.html");

      if (!fs.existsSync(indexPath)) {
        reject(
          new Error(`React production build not found:\n${indexPath}`)
        );
        return;
      }

      const mimeTypes = {
        ".html": "text/html",
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".ico": "image/x-icon",
        ".woff": "font/woff",
        ".woff2": "font/woff2",
        ".ttf": "font/ttf",
        ".webp": "image/webp",
      };

      frontendServer = http.createServer((req, res) => {
        let requestedPath;

        try {
          requestedPath = decodeURIComponent(
            new URL(
              req.url,
              `http://127.0.0.1:${FRONTEND_PORT}`
            ).pathname
          );
        } catch {
          res.writeHead(400);
          res.end("Bad request");
          return;
        }

        const relativePath = requestedPath.replace(/^\/+/, "");

        let filePath = path.resolve(
          frontendDirectory,
          relativePath
        );

        const resolvedFrontendDirectory = path.resolve(frontendDirectory);

        if (
          filePath !== resolvedFrontendDirectory &&
          !filePath.startsWith(resolvedFrontendDirectory + path.sep)
        ) {
          res.writeHead(403);
          res.end("Forbidden");
          return;
        }

        if (
          !fs.existsSync(filePath) ||
          fs.statSync(filePath).isDirectory()
        ) {
          filePath = indexPath;
        }

        const contentType =
          mimeTypes[path.extname(filePath).toLowerCase()] ||
          "application/octet-stream";

        res.writeHead(200, {
          "Content-Type": contentType,
          "Cache-Control": "no-cache",
        });

        fs.createReadStream(filePath).pipe(res);
      });

      frontendServer.once("error", reject);

      frontendServer.listen(
        FRONTEND_PORT,
        "127.0.0.1",
        resolve
      );
    });
  }

  function createWindow() {
    mainWindow = new BrowserWindow({
      width: 1400,
      height: 900,
      minWidth: 1000,
      minHeight: 650,
      show: false,
      backgroundColor: "#faf7f0",
      title: "Al-Harmain Khushbo Mahal",
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    mainWindow.once("ready-to-show", () => {
      mainWindow.show();
    });

    mainWindow.loadURL(
      `http://127.0.0.1:${FRONTEND_PORT}`
    );

    mainWindow.on("closed", () => {
      mainWindow = null;
    });
  }

  function isTrustedRenderer(event) {
    const url = event.senderFrame?.url || "";

    return (
      url.startsWith(`http://127.0.0.1:${FRONTEND_PORT}/`) ||
      url === `http://127.0.0.1:${FRONTEND_PORT}`
    );
  }

  async function createFullBackup(event) {
    if (!isTrustedRenderer(event)) {
      throw new Error("Untrusted application request.");
    }

    const { canceled, filePath } =
      await dialog.showSaveDialog(mainWindow, {
        title: "Save Al-Harmain Full Backup",
        defaultPath: `Al-Harmain-Backup-${new Date()
          .toISOString()
          .slice(0, 10)}.zip`,
        filters: [
          { name: "ZIP Backup", extensions: ["zip"] },
        ],
      });

    if (canceled || !filePath) {
      return { canceled: true };
    }

    const tempDirectory = path.join(
      app.getPath("temp"),
      `alharmain-backup-${Date.now()}`
    );

    const stageDirectory = path.join(
      tempDirectory,
      "backup"
    );

    let backendStopped = false;

    try {
      await stopBackend();
      backendStopped = true;

      fs.mkdirSync(stageDirectory, { recursive: true });

      const databasePath = path.join(
        dataDirectory,
        "database.sqlite3"
      );

      if (!fs.existsSync(databasePath)) {
        throw new Error(
          "The local database was not found. There is no shop data to back up."
        );
      }

      fs.copyFileSync(
        databasePath,
        path.join(stageDirectory, "database.sqlite3")
      );

      const mediaPath = path.join(dataDirectory, "media");

      if (fs.existsSync(mediaPath)) {
        fs.cpSync(
          mediaPath,
          path.join(stageDirectory, "media"),
          { recursive: true }
        );
      } else {
        fs.mkdirSync(
          path.join(stageDirectory, "media"),
          { recursive: true }
        );
      }

      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }

      await runPowerShell(
        "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory($env:ALH_BACKUP_STAGE, $env:ALH_BACKUP_DEST)",
        {
          ALH_BACKUP_STAGE: stageDirectory,
          ALH_BACKUP_DEST: filePath,
        }
      );

      return { canceled: false, filePath };
    } finally {
      if (backendStopped && !isQuitting) {
        await restartBackend();
      }

      fs.rmSync(tempDirectory, {
        recursive: true,
        force: true,
      });
    }
  }

  async function restoreFullBackup(event) {
    if (!isTrustedRenderer(event)) {
      throw new Error("Untrusted application request.");
    }

    const { canceled, filePaths } =
      await dialog.showOpenDialog(mainWindow, {
        title: "Select Al-Harmain Full Backup",
        properties: ["openFile"],
        filters: [
          { name: "ZIP Backup", extensions: ["zip"] },
        ],
      });

    if (canceled || !filePaths?.[0]) {
      return { canceled: true };
    }

    const archivePath = filePaths[0];

    const tempDirectory = path.join(
      app.getPath("temp"),
      `alharmain-restore-${Date.now()}`
    );

    const extractedDirectory = path.join(
      tempDirectory,
      "extracted"
    );

    const safetyDirectory = path.join(
      dataDirectory,
      `restore-safety-${Date.now()}`
    );

    let backendStopped = false;
    let safetyCreated = false;

    try {
      fs.mkdirSync(extractedDirectory, {
        recursive: true,
      });

      // Validate ZIP entries before extraction.
      const extractionScript = [
        "$ErrorActionPreference='Stop'",
        "Add-Type -AssemblyName System.IO.Compression.FileSystem",
        "$archive=[System.IO.Compression.ZipFile]::OpenRead($env:ALH_RESTORE_ARCHIVE)",
        "try { foreach($entry in $archive.Entries) { $name=$entry.FullName.Replace('\\','/'); if([System.IO.Path]::IsPathRooted($name) -or $name -match '(^|/)\\.\\.(/|$)' -or $name -match '^[A-Za-z]:') { throw 'Unsafe path in backup archive.' } } } finally { $archive.Dispose() }",
        "[System.IO.Compression.ZipFile]::ExtractToDirectory($env:ALH_RESTORE_ARCHIVE, $env:ALH_RESTORE_DEST)",
      ].join("; ");

      await runPowerShell(extractionScript, {
        ALH_RESTORE_ARCHIVE: archivePath,
        ALH_RESTORE_DEST: extractedDirectory,
      });

      const restoredDatabase = path.join(
        extractedDirectory,
        "database.sqlite3"
      );

      const restoredMedia = path.join(
        extractedDirectory,
        "media"
      );

      if (
        !fs.existsSync(restoredDatabase) ||
        !fs.statSync(restoredDatabase).isFile()
      ) {
        throw new Error(
          "Invalid backup. The ZIP must contain database.sqlite3 at its root."
        );
      }

      if (
        !fs.existsSync(restoredMedia) ||
        !fs.statSync(restoredMedia).isDirectory()
      ) {
        throw new Error(
          "Invalid backup. The ZIP must contain a media folder at its root."
        );
      }

      await stopBackend();
      backendStopped = true;

      fs.mkdirSync(safetyDirectory, {
        recursive: true,
      });

      const currentDatabase = path.join(
        dataDirectory,
        "database.sqlite3"
      );

      const currentMedia = path.join(
        dataDirectory,
        "media"
      );

      if (fs.existsSync(currentDatabase)) {
        fs.copyFileSync(
          currentDatabase,
          path.join(safetyDirectory, "database.sqlite3")
        );
      }

      if (fs.existsSync(currentMedia)) {
        fs.cpSync(
          currentMedia,
          path.join(safetyDirectory, "media"),
          { recursive: true }
        );
      }

      safetyCreated = true;

      fs.copyFileSync(
        restoredDatabase,
        currentDatabase
      );

      fs.rmSync(currentMedia, {
        recursive: true,
        force: true,
      });

      fs.cpSync(restoredMedia, currentMedia, {
        recursive: true,
      });

      await restartBackend();
      backendStopped = false;

      return {
        canceled: false,
        restored: true,
      };
    } catch (error) {
      if (safetyCreated) {
        try {
          const currentDatabase = path.join(
            dataDirectory,
            "database.sqlite3"
          );

          const currentMedia = path.join(
            dataDirectory,
            "media"
          );

          const safetyDatabase = path.join(
            safetyDirectory,
            "database.sqlite3"
          );

          const safetyMedia = path.join(
            safetyDirectory,
            "media"
          );

          if (fs.existsSync(safetyDatabase)) {
            fs.copyFileSync(
              safetyDatabase,
              currentDatabase
            );
          }

          fs.rmSync(currentMedia, {
            recursive: true,
            force: true,
          });

          if (fs.existsSync(safetyMedia)) {
            fs.cpSync(
              safetyMedia,
              currentMedia,
              { recursive: true }
            );
          }
        } catch (rollbackError) {
          console.error(
            "Backup restore rollback failed:",
            rollbackError
          );
        }
      }

      throw error;
    } finally {
      if (backendStopped && !isQuitting) {
        try {
          await restartBackend();
        } catch (restartError) {
          console.error(
            "Could not restart backend after backup operation:",
            restartError
          );
        }
      }

      fs.rmSync(tempDirectory, {
        recursive: true,
        force: true,
      });
    }
  }

  ipcMain.handle(
    "desktop:create-backup",
    createFullBackup
  );

  ipcMain.handle(
    "desktop:restore-backup",
    restoreFullBackup
  );

  async function startApplication() {
    try {
      await startBackend();
      await startFrontendServer();
      createWindow();
    } catch (error) {
      console.error("Desktop startup failed:", error);

      dialog.showErrorBox(
        "Al-Harmain Khushbo Mahal",
        `The application could not start.\n\n${error.message}`
      );

      app.quit();
    }
  }

  app.whenReady().then(startApplication);

  app.on("activate", () => {
    if (
      BrowserWindow.getAllWindows().length === 0 &&
      backendProcess &&
      backendProcess.exitCode === null &&
      frontendServer
    ) {
      createWindow();
    }
  });

  app.on("before-quit", () => {
    isQuitting = true;

    if (frontendServer) {
      frontendServer.close();
      frontendServer = null;
    }

    if (
      backendProcess &&
      backendProcess.exitCode === null
    ) {
      backendProcess.kill();
    }
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}