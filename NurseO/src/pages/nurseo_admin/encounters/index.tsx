import Link from "next/link"
import { Button } from "~/components/common/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/common/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/common/ui/table"
import { api, type RouterOutputs } from "~/utils/api"
import PageView from "../_PageView"

type Recording = RouterOutputs["admin"]["getEncounterRecordings"]["recordings"][number]

/** Experimental: the recorded encounters, and the votes for the charts the AI models wrote from them */
export default function EncountersPage() {
    const { data, error } = api.admin.getEncounterRecordings.useQuery(undefined, { refetchInterval: 10_000 })

    return (
        <PageView>
            <Card className="mb-[8vh] mt-[12vh] h-[78vh] w-[70vw] overflow-y-auto">
                <CardHeader>
                    <CardTitle>Encounter Recordings</CardTitle>
                    <CardDescription>
                        Each recording is charted by two AI models. Listen, compare, and vote for the better chart. The models are mixed, so Model A is not the same one every time.
                        The AI writes on its own copy of the patient, never on the student&apos;s chart.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {error ? <p role="alert" className="text-red">Could not load the recordings: {error.message}</p> : null}
                    {data && !data.isGeminiReady ? <p role="alert" className="mb-4 text-red">No charts are being written, because GEMINI_API_KEY is not set in .env.</p> : null}

                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Patient</TableHead>
                                <TableHead>Recorded</TableHead>
                                <TableHead>AI Charts</TableHead>
                                <TableHead>Votes</TableHead>
                                <TableHead className="w-[100px]">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data?.recordings.map(r =>
                                <TableRow key={r.id}>
                                    <TableCell className="font-medium">{r.patientName}</TableCell>
                                    <TableCell>{r.recordedAt.toLocaleString()}</TableCell>
                                    <TableCell>{describeStatus(r)}</TableCell>
                                    <TableCell>{r.drafts.map(d => `${d.name}: ${d.votes}`).join(", ")}</TableCell>
                                    <TableCell><Link href={`/nurseo_admin/encounters/${r.id}`}><Button size="sm">Review</Button></Link></TableCell>
                                </TableRow>)}
                        </TableBody>
                    </Table>
                    {data?.recordings.length === 0 ? <p className="py-8 text-center">No encounters were recorded yet.</p> : null}
                </CardContent>
            </Card>
        </PageView>
    )
}

function describeStatus({ drafts }: Recording) {
    const count = (status: string) => drafts.filter(d => d.status === status).length
    if (count("recording")) return "Recording"
    if (count("processing")) return "Writing"
    if (count("waiting")) return "Waiting"
    return count("failed") ? `${count("failed")} failed` : "Ready"
}
