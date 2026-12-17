#define MyAppName "Aether Launcher"
#define MyAppVersion "2.0.0"
#define MyAppPublisher "Aether Launcher"
#define MyAppExeName "Aether Launcher.exe"
#define MyAppId "{{A83D6876-73B7-49E3-9F62-4ACB69D4EF13}"

#ifndef ProjectRoot
  #define ProjectRoot ".."
#endif
#ifndef MyPrivilegesRequired
  #define MyPrivilegesRequired "admin"
#endif
#ifndef MyDefaultDir
  #define MyDefaultDir "{autopf}\Aether Launcher"
#endif
#ifndef MyLegacyInstallDir
  #define MyLegacyInstallDir "{autopf}\Aether Launcher"
#endif
#ifndef MyOutputBaseFilename
  #define MyOutputBaseFilename "Aether-Launcher-" + MyAppVersion + "-setup"
#endif
#ifndef MyCompression
  #define MyCompression "lzma2/ultra64"
#endif

[Setup]
AppId={#MyAppId}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppCopyright=Copyright (C) 2026 Aether Launcher
VersionInfoVersion=2.0.0.0
VersionInfoProductVersion={#MyAppVersion}
VersionInfoProductName={#MyAppName}
VersionInfoDescription={#MyAppName} official installer
DefaultDirName={#MyDefaultDir}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
DisableWelcomePage=no
OutputDir={#ProjectRoot}\dist
OutputBaseFilename={#MyOutputBaseFilename}
SetupIconFile={#ProjectRoot}\build\icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName={#MyAppName} {#MyAppVersion}
WizardStyle=modern dynamic
WizardImageFile={#ProjectRoot}\build\aether-wizard.bmp
WizardSmallImageFile={#ProjectRoot}\build\aether-wizard-small.bmp
WizardImageFileDynamicDark={#ProjectRoot}\build\aether-wizard.bmp
WizardSmallImageFileDynamicDark={#ProjectRoot}\build\aether-wizard-small.bmp
WizardImageStretch=yes
WizardSizePercent=110
Compression={#MyCompression}
SolidCompression=yes
LZMAUseSeparateProcess=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
PrivilegesRequired={#MyPrivilegesRequired}
CloseApplications=yes
CloseApplicationsFilter=*.exe,*.dll,*.pak,*.bin
RestartApplications=no
SetupLogging=yes
UsePreviousAppDir=yes
UsePreviousGroup=yes
UsePreviousTasks=yes
UsePreviousLanguage=yes
ChangesAssociations=no
AllowUNCPath=no
DirExistsWarning=auto

[Languages]
Name: "chinesesimp"; MessagesFile: "{#ProjectRoot}\build\languages\ChineseSimplified.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
chinesesimp.UninstallShortcut=卸载 Aether Launcher
english.UninstallShortcut=Uninstall Aether Launcher

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: checkedonce

[Files]
Source: "{#ProjectRoot}\dist\win-unpacked\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#ProjectRoot}\docs\README.zh-CN.md"; DestDir: "{app}\docs"; DestName: "README.zh-CN.md"; Flags: ignoreversion
Source: "{#ProjectRoot}\docs\README.md"; DestDir: "{app}\docs"; DestName: "README.md"; Flags: ignoreversion
Source: "{#ProjectRoot}\docs\RELEASE-NOTES-2.0.0.zh-CN.md"; DestDir: "{app}\docs"; Flags: ignoreversion
Source: "{#ProjectRoot}\docs\RELEASE-NOTES-2.0.0.md"; DestDir: "{app}\docs"; Flags: ignoreversion
Source: "{#ProjectRoot}\docs\UNINSTALL.zh-CN.md"; DestDir: "{app}\docs"; Flags: ignoreversion
Source: "{#ProjectRoot}\docs\UNINSTALL.md"; DestDir: "{app}\docs"; Flags: ignoreversion

[InstallDelete]
Type: files; Name: "{app}\resources\Aether-Launcher-Full-Uninstall.exe"
Type: files; Name: "{group}\Aether Launcher 完整卸载工具.lnk"
Type: files; Name: "{group}\Aether Launcher Full Uninstaller.lnk"

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"
Name: "{autoprograms}\{cm:UninstallShortcut}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; Tasks: desktopicon

[Registry]
Root: HKA; Subkey: "Software\Microsoft\Windows\CurrentVersion\App Paths\{#MyAppExeName}"; ValueType: string; ValueName: ""; ValueData: "{app}\{#MyAppExeName}"; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Microsoft\Windows\CurrentVersion\App Paths\{#MyAppExeName}"; ValueType: string; ValueName: "Path"; ValueData: "{app}"; Flags: uninsdeletekey

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[Code]
const
  LegacyInstallDir = '{#MyLegacyInstallDir}';

procedure InitializeWizard;
begin
  WizardForm.Caption := 'Aether Launcher 2.0.0';
  if ActiveLanguage = 'chinesesimp' then
  begin
    WizardForm.WelcomeLabel1.Caption := '安装 Aether Launcher 2.0.0';
    WizardForm.WelcomeLabel2.Caption :=
      '全面重做的 Command Center 界面。'#13#10#13#10 +
      '统一的信息层级、更大的字号与控件、命令面板、快捷启动台、' +
      '内容中心、实例体检修复、服务器管家和存档备份。'#13#10#13#10 +
      '安装程序会自动替换旧测试版，同时默认保留你的实例、存档和模组。';
  end
  else
  begin
    WizardForm.WelcomeLabel1.Caption := 'Install Aether Launcher 2.0.0';
    WizardForm.WelcomeLabel2.Caption :=
      'A fully redesigned Command Center interface.'#13#10#13#10 +
      'Clearer hierarchy, larger controls, a global command palette, quick launch deck, ' +
      'content centers, instance health repair, Server Control Room, and world backups.'#13#10#13#10 +
      'Setup replaces the previous test build while preserving existing instances, saves, and mods by default.';
  end;
end;

function FindText(const Text, Search: String; Start: Integer): Integer;
var
  I: Integer;
  Needle: String;
begin
  Result := 0;
  Needle := Search;
  if (Start < 1) or (Start > Length(Text)) or (Needle = '') then
    Exit;
  for I := Start to Length(Text) - Length(Needle) + 1 do
  begin
    if Copy(Text, I, Length(Needle)) = Needle then
    begin
      Result := I;
      Exit;
    end;
  end;
end;

function ExtractJsonString(const Json, KeyName: String): String;
var
  KeyPos, ValueStart, I: Integer;
  Ch: Char;
begin
  Result := '';
  KeyPos := FindText(Json, '"' + KeyName + '"', 1);
  if KeyPos = 0 then
    Exit;
  ValueStart := FindText(Json, '"', FindText(Json, ':', KeyPos + Length(KeyName) + 2) + 1);
  if ValueStart = 0 then
    Exit;
  I := ValueStart + 1;
  while I <= Length(Json) do
  begin
    Ch := Json[I];
    if Ch = '"' then
      Break;
    if Ch = '\' then
    begin
      Inc(I);
      if I > Length(Json) then
        Break;
      Ch := Json[I];
      if Ch = 'n' then Result := Result + #10
      else if Ch = 'r' then Result := Result + #13
      else if Ch = 't' then Result := Result + #9
      else Result := Result + Ch;
    end
    else
      Result := Result + Ch;
    Inc(I);
  end;
end;

function IsSafeDataPath(const Path: String): Boolean;
var
  Normalized: String;
begin
  Result := False;
  Normalized := RemoveBackslashUnlessRoot(Path);
  if Length(Normalized) < 4 then
    Exit;
  if CompareText(Normalized, RemoveBackslashUnlessRoot(ExpandConstant('{userprofile}'))) = 0 then
    Exit;
  if CompareText(Normalized, RemoveBackslashUnlessRoot(ExpandConstant('{sd}'))) = 0 then
    Exit;
  Result := True;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  LegacyUninstaller: String;
  ResultCode: Integer;
begin
  Result := '';
  LegacyUninstaller := ExpandConstant(LegacyInstallDir + '\Uninstall Aether Launcher.exe');
  if FileExists(LegacyUninstaller) then
  begin
    Exec(LegacyUninstaller, '/S', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    Sleep(1500);
  end;
  Exec('taskkill.exe', '/IM "Aether Launcher.exe" /F /T', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  ConfigPath, ConfigText, CustomGameDir, DefaultGameDir, MessageText: String;
  ConfigLines: TArrayOfString;
  I: Integer;
  RemoveData: Boolean;
begin
  if CurUninstallStep <> usUninstall then
    Exit;
  RemoveData := False;
  ConfigPath := ExpandConstant('{userappdata}\Aether Launcher\config.json');
  ConfigText := '';
  if FileExists(ConfigPath) then
  begin
    if LoadStringsFromFile(ConfigPath, ConfigLines) then
      for I := 0 to GetArrayLength(ConfigLines) - 1 do
        ConfigText := ConfigText + ConfigLines[I] + #10;
  end;
  CustomGameDir := ExtractJsonString(ConfigText, 'gameDirectory');
  DefaultGameDir := ExpandConstant('{userappdata}\Aether Launcher\game');

  if not UninstallSilent then
  begin
    MessageText := '是否同时删除 Aether Launcher 的用户数据？'#13#10#13#10 +
      '包括实例、存档、模组、资源包、光影、账户、配置和下载缓存。'#13#10 +
      '此操作无法恢复。'#13#10#13#10 +
      '选择“否”将保留所有用户数据，仅卸载程序。';
    if (CustomGameDir <> '') and (CompareText(RemoveBackslashUnlessRoot(CustomGameDir), RemoveBackslashUnlessRoot(DefaultGameDir)) <> 0) then
      MessageText := MessageText + #13#10#13#10 + '检测到自定义游戏目录：' + #13#10 + CustomGameDir;
    RemoveData := MsgBox(MessageText, mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES;
  end;

  if RemoveData then
  begin
    DelTree(ExpandConstant('{userappdata}\Aether Launcher'), True, True, True);
    DelTree(ExpandConstant('{localappdata}\Aether Launcher'), True, True, True);
    DelTree(ExpandConstant('{localappdata}\aether-launcher-updater'), True, True, True);
    DelTree(ExpandConstant('{localappdata}\CrashDumps\Aether Launcher.exe'), True, True, True);
    if (CustomGameDir <> '') and
       (CompareText(RemoveBackslashUnlessRoot(CustomGameDir), RemoveBackslashUnlessRoot(DefaultGameDir)) <> 0) and
       IsSafeDataPath(CustomGameDir) then
      DelTree(CustomGameDir, True, True, True);
  end;
end;
