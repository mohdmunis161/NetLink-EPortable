// NetLink Shutdown Helper - Self-Sufficient Version
// Receives credentials, blocks shutdown, performs logout, then releases
// Compiled once, bundled with Electron app

#define UNICODE
#define _UNICODE
#include <windows.h>
#include <winhttp.h>
#include <string>
#include <sstream>

#pragma comment(lib, "winhttp.lib")

// Global credentials (passed via command line)
std::wstring g_username;
std::wstring g_password;

// Perform HTTP POST logout to Sophos
bool PerformLogout() {
    // Sophos logout URL: http://172.16.68.6:8090/logout.xml
    HINTERNET hSession = WinHttpOpen(
        L"NetLink/1.0",
        WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
        WINHTTP_NO_PROXY_NAME,
        WINHTTP_NO_PROXY_BYPASS,
        0
    );
    
    if (!hSession) return false;
    
    HINTERNET hConnect = WinHttpConnect(
        hSession,
        L"172.16.68.6",
        8090,
        0
    );
    
    if (!hConnect) {
        WinHttpCloseHandle(hSession);
        return false;
    }
    
    HINTERNET hRequest = WinHttpOpenRequest(
        hConnect,
        L"POST",
        L"/logout.xml",
        NULL,
        WINHTTP_NO_REFERER,
        WINHTTP_DEFAULT_ACCEPT_TYPES,
        0
    );
    
    if (!hRequest) {
        WinHttpCloseHandle(hConnect);
        WinHttpCloseHandle(hSession);
        return false;
    }
    
    // Build POST body
    std::wstringstream bodyStream;
    bodyStream << L"mode=193&username=" << g_username 
               << L"&a=" << GetTickCount64() 
               << L"&producttype=0";
    std::wstring bodyW = bodyStream.str();
    
    // Convert to UTF-8 for sending
    int bodyLen = WideCharToMultiByte(CP_UTF8, 0, bodyW.c_str(), -1, NULL, 0, NULL, NULL);
    char* bodyA = new char[bodyLen];
    WideCharToMultiByte(CP_UTF8, 0, bodyW.c_str(), -1, bodyA, bodyLen, NULL, NULL);
    
    // Set headers
    const wchar_t* headers = L"Content-Type: application/x-www-form-urlencoded";
    
    // Send request
    BOOL result = WinHttpSendRequest(
        hRequest,
        headers,
        -1,
        bodyA,
        bodyLen - 1,
        bodyLen - 1,
        0
    );
    
    if (result) {
        result = WinHttpReceiveResponse(hRequest, NULL);
    }
    
    delete[] bodyA;
    WinHttpCloseHandle(hRequest);
    WinHttpCloseHandle(hConnect);
    WinHttpCloseHandle(hSession);
    
    return result ? true : false;
}

LRESULT CALLBACK WindowProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    switch (msg) {
        case WM_QUERYENDSESSION:
            // Windows is asking if we can shut down
            // Block it, do logout, wait, then allow
            {
                // Perform logout
                PerformLogout();
                
                // Wait 10 seconds for visibility (user can see the screen)
                Sleep(10000);
                
                // Clean up and allow shutdown
                ShutdownBlockReasonDestroy(hwnd);
                PostQuitMessage(0);
            }
            return TRUE; // Now allow shutdown
        
        case WM_ENDSESSION:
            PostQuitMessage(0);
            return 0;
        
        case WM_CLOSE:
            // Electron killed us (user disconnected)
            ShutdownBlockReasonDestroy(hwnd);
            PostQuitMessage(0);
            return 0;
        
        case WM_DESTROY:
            PostQuitMessage(0);
            return 0;
    }
    return DefWindowProc(hwnd, msg, wParam, lParam);
}

int WINAPI WinMain(HINSTANCE hInstance, HINSTANCE hPrevInstance, LPSTR lpCmdLine, int nCmdShow) {
    // Parse command line arguments: username password
    int argc;
    LPWSTR* argv = CommandLineToArgvW(GetCommandLineW(), &argc);
    
    if (argc >= 2) {
        g_username = argv[1];
    }
    // Password not needed for logout, but keep for future use
    if (argc >= 3) {
        g_password = argv[2];
    }
    
    LocalFree(argv);
    
    // Register window class
    const wchar_t CLASS_NAME[] = L"NetLinkShutdownHelper";
    
    WNDCLASS wc = {};
    wc.lpfnWndProc = WindowProc;
    wc.hInstance = hInstance;
    wc.lpszClassName = CLASS_NAME;
    
    RegisterClass(&wc);
    
    // Create hidden window (needed for shutdown messages)
    HWND hwnd = CreateWindowEx(
        0,
        CLASS_NAME,
        L"NetLink Shutdown Helper",
        WS_OVERLAPPEDWINDOW,
        CW_USEDEFAULT, CW_USEDEFAULT, CW_USEDEFAULT, CW_USEDEFAULT,
        NULL, NULL, hInstance, NULL
    );
    
    if (hwnd == NULL) {
        return 1;
    }
    
    // Register shutdown block reason
    ShutdownBlockReasonCreate(hwnd, L"NetLink is logging you out from Sophos...");
    
    // Message loop - wait for messages
    MSG msg = {};
    while (GetMessage(&msg, NULL, 0, 0)) {
        TranslateMessage(&msg);
        DispatchMessage(&msg);
    }
    
    return 0;
}
