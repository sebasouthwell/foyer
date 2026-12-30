; Foyer's installer, for Inno Setup 6. tools/release.ps1 runs it with /DVersion, /DFrom (the built files) and /DTo.
; It installs for one person, so it needs no administrator. The Update button in Foyer runs the same file with /UPDATE=1 /PID=n.
#ifndef AppId
  #define AppId "{8E0C5C1B-5B7A-4B0E-9C35-F0E7A5D1C2F4}"
#endif
; Somewhere else for the shortcuts, for a trial that leaves the real Start menu and desktop alone.
#ifndef Menu
  #define Menu "{autoprograms}"
  #define Desk "{autodesktop}"
#endif

[Setup]
AppId={{#AppId}
AppName=Foyer
AppVersion={#Version}
AppVerName=Foyer {#Version}
AppPublisher=The Foyer contributors
AppPublisherURL={#Url}
AppSupportURL={#Url}/issues
AppUpdatesURL={#Url}/releases
VersionInfoVersion={#Version}
DefaultDirName={localappdata}\Programs\Foyer
DisableProgramGroupPage=yes
DisableDirPage=auto
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
SetupIconFile={#From}\..\foyer.ico
UninstallDisplayIcon={app}\Foyer.exe
OutputDir={#To}
OutputBaseFilename=Foyer-Setup-{#Version}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
; Follows Windows, and asks only when that is neither of them.
ShowLanguageDialog=auto
CloseApplications=yes
RestartApplications=no

[Languages]
Name: en; MessagesFile: "compiler:Default.isl"
Name: fr; MessagesFile: "compiler:Languages\French.isl"

[CustomMessages]
en.Desktop=Put a shortcut on the desktop
fr.Desktop=Mettre un raccourci sur le bureau
en.Open=Open Foyer
fr.Open=Ouvrir Foyer
en.Again=Install it again
fr.Again=Le réinstaller
en.Newer=Install version {#Version}
fr.Newer=Installer la version {#Version}
en.Uninstall=Uninstall Foyer
fr.Uninstall=Désinstaller Foyer
en.Here=Foyer is already on this PC
fr.Here=Foyer est déjà sur ce PC
en.HereText=This is version %1. Installing keeps your sign-ins, settings, and the apps and skins you added.
fr.HereText=C’est la version %1. L’installation conserve vos connexions, vos réglages, ainsi que les applications et habillages ajoutés.
en.NoWeb=Foyer shows its pages with Microsoft Edge WebView2, which this PC does not have. Windows 11 comes with it.%n%nOpen Microsoft's download page now? You can carry on here meanwhile.
fr.NoWeb=Foyer affiche ses pages avec Microsoft Edge WebView2, absent de ce PC. Windows 11 l’inclut.%n%nOuvrir la page de téléchargement de Microsoft ? Vous pouvez continuer ici en attendant.
en.Forget=Also delete what Foyer kept for you? That is your sign-ins, saved titles, history and settings.%n%nChoose No if you may install it again.
fr.Forget=Supprimer aussi ce que Foyer a conservé pour vous ? Il s’agit de vos connexions, titres enregistrés, historique et réglages.%n%nChoisissez Non si vous comptez le réinstaller.

[Tasks]
Name: desktop; Description: "{cm:Desktop}"

[InstallDelete]
; Foyer's own screens are replaced whole, so that nothing old is left in them. Services, modules and skins someone added stay.
Type: filesandordirs; Name: "{app}\ui"

[Files]
Source: "{#From}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
; After the first time they may have a skin's name and picture, so an update leaves them alone.
Name: "{#Menu}\Foyer"; Filename: "{app}\Foyer.exe"; Check: not Updating
Name: "{#Desk}\Foyer"; Filename: "{app}\Foyer.exe"; Tasks: desktop; Check: not Updating

[Run]
Filename: "{app}\Foyer.exe"; Description: "{cm:Open}"; Flags: nowait postinstall skipifsilent
Filename: "{app}\Foyer.exe"; Flags: nowait; Check: Updating

[UninstallRun]
Filename: "{app}\Foyer.exe"; Parameters: "--remove-shortcuts"; RunOnceId: "Shortcuts"; Flags: runhidden

[Code]
function OpenProcess(Access: LongWord; Inherit: LongWord; Id: LongWord): THandle; external 'OpenProcess@kernel32.dll stdcall';
function WaitForSingleObject(H: THandle; Time: LongWord): LongWord; external 'WaitForSingleObject@kernel32.dll stdcall';
function CloseHandle(H: THandle): LongWord; external 'CloseHandle@kernel32.dll stdcall';

function Updating: Boolean;
begin
  Result := ExpandConstant('{param:UPDATE|0}') = '1';
end;

function HasWebView2: Boolean;
var V, Key: String;
begin
  Key := 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
  Result := (RegQueryStringValue(HKLM32, 'SOFTWARE\' + Key, 'pv', V) or RegQueryStringValue(HKCU, 'Software\' + Key, 'pv', V)) and (V <> '') and (V <> '0.0.0.0');
end;

{ The uninstaller of the Foyer that is here already, or nothing. }
function Uninstaller(var Version: String): String;
var Key: String;
begin
  Key := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\' + '{#AppId}' + '_is1';
  Result := '';
  if RegQueryStringValue(HKCU, Key, 'UninstallString', Result) then Result := RemoveQuotes(Result);
  if not FileExists(Result) then Result := '';
  if not RegQueryStringValue(HKCU, Key, 'DisplayVersion', Version) then Version := '';
end;

function InitializeSetup: Boolean;
var H: THandle; Id, Code: Integer; Old, Version, Go: String;
begin
  Result := True;
  Old := Uninstaller(Version);
  Log('Here already: ' + Version + ' ' + Old);
  if not Updating and (Old <> '') and not WizardSilent then begin
    if Version = '{#Version}' then Go := CustomMessage('Again') else Go := CustomMessage('Newer');
    case TaskDialogMsgBox(CustomMessage('Here'), FmtMessage(CustomMessage('HereText'), [Version]), mbConfirmation, MB_YESNOCANCEL, [Go, CustomMessage('Uninstall')], 0) of
      IDNO: begin Exec(Old, '', '', SW_SHOWNORMAL, ewNoWait, Code); Result := False; Exit; end;
      IDCANCEL: begin Result := False; Exit; end;
    end;
  end;
  { The Foyer that started this update closes first, which can take a moment. }
  Id := StrToIntDef(ExpandConstant('{param:PID|0}'), 0);
  if Id > 0 then begin
    H := OpenProcess($100000, 0, Id);
    if H <> 0 then begin WaitForSingleObject(H, 30000); CloseHandle(H); end;
  end;
  if not HasWebView2 and not WizardSilent then
    if MsgBox(CustomMessage('NoWeb'), mbConfirmation, MB_YESNO) = IDYES then
      ShellExec('open', 'https://developer.microsoft.com/microsoft-edge/webview2/#download', '', '', SW_SHOWNORMAL, ewNoWait, Code);
end;

procedure CurUninstallStepChanged(Step: TUninstallStep);
begin
  if (Step = usPostUninstall) and not UninstallSilent and DirExists(ExpandConstant('{localappdata}\Foyer')) then
    if MsgBox(CustomMessage('Forget'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
      DelTree(ExpandConstant('{localappdata}\Foyer'), True, True, True);
end;
