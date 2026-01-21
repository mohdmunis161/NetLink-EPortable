# Shutdown Helper Compilation

## Prerequisites

You need MinGW-w64 (already installed based on previous compilation).

---

## Compilation Command

The new version uses WinHTTP, so we need to link against it:

```cmd
cd c:\Users\munis\netlink_project\NetLink_EPortable\native
g++ -static -mwindows -o shutdown-helper.exe shutdown-helper.cpp -lwinhttp -lshell32
```

---

## Verification

After compilation, you should have:
```
native/
├── shutdown-helper.cpp    (source ~170 lines)
└── shutdown-helper.exe    (compiled binary ~100-200 KB)
```

---

## How It Works

1. Electron spawns: `shutdown-helper.exe "username"`
2. Helper stores username in memory
3. On Windows shutdown → Helper blocks, sends logout HTTP POST, waits 3s, exits
4. Shutdown proceeds

---

## Packaging

Add to `package.json` for electron-builder:

```json
"build": {
  "extraResources": [
    {
      "from": "native/shutdown-helper.exe",
      "to": "shutdown-helper.exe"
    }
  ]
}
```
