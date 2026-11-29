import Foundation

let hostPath = "/Applications/Free Download Manager.app/Contents/MacOS/wenativehost"
let process = Process()
process.executableURL = URL(fileURLWithPath: hostPath)
process.arguments = ["chrome-extension://ahmpjcflkgiildlgicmcieglgoilbfdp/"]

let input = Pipe()
let output = Pipe()
let errors = Pipe()
process.standardInput = input
process.standardOutput = output
process.standardError = errors

try process.run()

func send(_ object: [String: Any]) throws {
    let data = try JSONSerialization.data(withJSONObject: object)
    var length = UInt32(data.count).littleEndian
    let header = Data(bytes: &length, count: 4)
    input.fileHandleForWriting.write(header)
    input.fileHandleForWriting.write(data)
}

func receive() -> [String: Any]? {
    let handle = output.fileHandleForReading
    let header = handle.readData(ofLength: 4)
    guard header.count == 4 else { return nil }
    let length = header.withUnsafeBytes { $0.load(as: UInt32.self) }
    let body = handle.readData(ofLength: Int(length))
    return try? JSONSerialization.jsonObject(with: body) as? [String: Any]
}

try send([
    "id": "1",
    "type": "handshake",
    "handshake": ["api_version": "2", "browser": "Safari"]
])
print("HANDSHAKE:", receive() ?? [:])

try send(["id": "2", "type": "query_settings"])
print("SETTINGS:", receive() ?? [:])

input.fileHandleForWriting.closeFile()
process.terminate()
process.waitUntilExit()
