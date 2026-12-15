import SwiftUI
import UserNotifications

private let site = URL(string: "https://recoveryatlas.vercel.app")!
struct Listing: Identifiable, Codable {
    let id, name, city, state, address, description, sourceCheckedAt: String
    let sourceUrl: String
    let meeting: Meeting?
    struct Meeting: Codable { let days: [Int]; let time, timezone: String }
    var live: URL {
        var c = URLComponents(url: site, resolvingAgainstBaseURL: false)!
        c.queryItems = [URLQueryItem(name: "resource", value: id)]
        return c.url!
    }
}
struct DeviceCopy: Identifiable, Codable { let listing: Listing; let saved: Date; var id: String { listing.id } }
@MainActor final class Library: ObservableObject {
    @Published var items: [DeviceCopy] = []
    @Published var error = ""
    private let file: URL
    init() {
        file = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("DeviceCopies/listings.json")
        do {
            if FileManager.default.fileExists(atPath: file.path) { items = try JSONDecoder().decode([DeviceCopy].self, from: Data(contentsOf: file)) }
        } catch { self.error = "The device copy could not be read." }
    }
    func change(_ listing: Listing?, remove: String? = nil) {
        var next = items.filter { $0.id != (remove ?? listing?.id) }
        if let listing { next.insert(DeviceCopy(listing: listing, saved: Date()), at: 0) }
        do {
            var folder = file.deletingLastPathComponent()
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.complete])
            var v = URLResourceValues(); v.isExcludedFromBackup = true; try folder.setResourceValues(v)
            try JSONEncoder().encode(next).write(to: file, options: [.atomic, .completeFileProtection])
            items = next; error = ""
        } catch { self.error = "Could not change the offline copy. Please try again." }
    }
}
@main struct RecoveryAtlasApp: App {
    @StateObject private var library = Library()
    var body: some Scene { WindowGroup {
        TabView {
            Directory().tabItem { Label("Explore", systemImage: "map") }
            NavigationStack { List {
                Text("Only listings you choose are kept on this device. Saved schedules can change; check the source before traveling.")
                if library.items.isEmpty { Text("No saved listings. Open a result in Explore to keep an offline copy.").foregroundStyle(.secondary) }
                ForEach(library.items) { item in NavigationLink { Detail(listing: item.listing) } label: { VStack(alignment:.leading) { Text(item.listing.name); Text("Saved "+item.saved.formatted(date:.abbreviated,time:.shortened)).font(.caption) } } }
            }.navigationTitle("Saved on iPhone") }.tabItem { Label("Saved", systemImage:"bookmark") }
            LocalReminders().tabItem { Label("Reminders",systemImage:"bell") }
        }.environmentObject(library).tint(Color(red:0.17,green:0.48,blue:0.37))
    } }
}
struct Directory: View {
    @State private var query = "", state = "", category = "all", status = ""
    @State private var results: [Listing] = []
    @State private var busy = false
    private struct Page: Decodable { let resources: [Listing]; let total: Int }
    var body: some View { NavigationStack { List {
        Section("Find support") {
            TextField("Meeting, service, or keyword", text:$query).submitLabel(.search).onSubmit { if !busy { Task { await search() } } }
            TextField("State abbreviation (optional)",text:$state).textInputAutocapitalization(.characters).autocorrectionDisabled()
            Picker("Category",selection:$category) { Text("All resources").tag("all"); Text("Meetings").tag("meetings"); Text("Treatment").tag("treatment"); Text("Mental health").tag("mental-health"); Text("Practical support").tag("support") }
            Button(busy ? "Searching…" : "Search directory") { Task { await search() } }.disabled(busy)
            Link("Open full directory and map",destination:site)
        }
        if !status.isEmpty { Text(status).foregroundStyle(.secondary) }
        ForEach(results) { r in NavigationLink { Detail(listing:r) } label: { VStack(alignment:.leading,spacing:5) { Text(r.name).font(.headline); Text([r.city,r.state].filter{!$0.isEmpty}.joined(separator:", ")).font(.subheadline) } } }
    }.navigationTitle("Recovery Atlas") } }
    @MainActor func search() async {
        guard !busy else {return}
        let s = state.trimmingCharacters(in:.whitespacesAndNewlines).uppercased()
        guard s.isEmpty || s.range(of:"^[A-Z]{2}$",options:.regularExpression) != nil else { status="Use a two-letter state or territory abbreviation."; return }
        busy=true;status="";results=[];defer {busy=false}
        do {
            var req=URLRequest(url:site.appendingPathComponent("api/search"));req.httpMethod="POST";req.timeoutInterval=25
            req.setValue("application/json",forHTTPHeaderField:"Content-Type");req.setValue(site.absoluteString,forHTTPHeaderField:"Origin")
            let filters:[String:Any]=["query":String(query.prefix(200)),"state":s,"category":category,"format":"","fellowship":"","payment":"","service":"","language":"","accessibility":false,"population":"","day":"","soon":false,"radius":25,"center":NSNull(),"bounds":NSNull(),"savedOnly":false,"timeZone":TimeZone.current.identifier]
            req.httpBody=try JSONSerialization.data(withJSONObject:["filters":filters,"saved":[],"limit":40,"offset":0] as [String:Any])
            let session=URLSession(configuration:.ephemeral);defer {session.finishTasksAndInvalidate()}
            let (data,response)=try await session.data(for:req)
            guard let http=response as? HTTPURLResponse,http.statusCode==200 else {status="The directory could not complete this search. Check your state abbreviation or try the full directory.";return}
            let page=try JSONDecoder().decode(Page.self,from:data);results=page.resources
            status=page.total==0 ? "No matches. Try a broader search." : "Showing "+String(results.count)+" of "+String(page.total)+" matches. Refine your search or use the full directory."
        } catch {status="Live search is unavailable. Saved device copies remain available."}
    }
}
struct Detail: View {
    let listing: Listing
    @EnvironmentObject var library: Library
    @State private var askSave = false
    var body: some View { List {
        Section { Text(listing.name).font(.title2.bold());if !listing.address.isEmpty {Text(listing.address)};Text(listing.description) }
        if let m=listing.meeting { Section("Published schedule") {
            Text(m.days.compactMap { (0...6).contains($0) ? Calendar.current.weekdaySymbols[$0] : nil }.joined(separator:", "))
            Text(m.time+" · "+m.timezone)
            Text("A recurring schedule, not a live confirmation. Check the source for exceptions.").font(.footnote)
        } }
        Section("Source") { Text("Source reviewed "+listing.sourceCheckedAt)
            if let u=URL(string:listing.sourceUrl),u.scheme=="https" {Link("Check original source",destination:u)}
            Link("Full Recovery Atlas listing",destination:listing.live)
        }
        Section("Device copy") {
            if library.items.contains(where:{$0.id==listing.id}) { Button("Remove offline copy",role:.destructive){library.change(nil,remove:listing.id)} } else {Button("Save offline on this iPhone"){askSave=true} }
            if !library.error.isEmpty {Text(library.error)}
        }
    }.navigationTitle("Listing").navigationBarTitleDisplayMode(.inline)
    .confirmationDialog("Keep a copy on this iPhone?",isPresented:$askSave) { Button("Save on this device"){library.change(listing)};Button("Cancel",role:.cancel){} } message: {Text("Anyone with access to the unlocked app can see the listing. Remove it from Saved at any time.")} }
}
struct LocalReminders: View {
    @State private var when=Date().addingTimeInterval(900), note="", pending:Date?
    @State private var busy=false
    private let id="personal-reminder"
    var body: some View {NavigationStack { Form {
        Section("One-time reminder") {
            Text("Your iPhone schedules this alert locally. No account, push token or meeting details are sent to a server. The app name and icon can appear on the Lock Screen.")
            DatePicker("When",selection:$when,in:Date()...,displayedComponents:[.date,.hourAndMinute])
            Button("Schedule on this iPhone") {Task{await schedule()}}.disabled(busy)
        }
        if let pending {Section("Pending"){Text(pending.formatted());Button("Cancel reminder",role:.destructive){UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers:[id]);self.pending=nil;note="Cancelled."}}}
        if !note.isEmpty {Text(note)}
    }.navigationTitle("Reminders").task{await refresh()} } }
    @MainActor func refresh() async {
        let all=await UNUserNotificationCenter.current().pendingNotificationRequests()
        pending=(all.first{$0.identifier==id}?.trigger as? UNTimeIntervalNotificationTrigger)?.nextTriggerDate()
    }
    @MainActor func schedule() async {
        busy=true;defer{busy=false}
        do{guard try await UNUserNotificationCenter.current().requestAuthorization(options:[.alert,.sound]) else {note="Notifications are off. Check Settings to allow alerts.";return}
            let interval=when.timeIntervalSinceNow;guard interval>=60 else {note="Select a time at least one minute in the future.";return}
            let content=UNMutableNotificationContent();content.title="Personal reminder";content.body="You set a reminder for now.";content.sound = .default
            try await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier:id,content:content,trigger:UNTimeIntervalNotificationTrigger(timeInterval:interval,repeats:false)))
            await refresh();note="Scheduled. Focus settings can silence alerts."
        }catch{note="The reminder could not be scheduled."}
    }
}
